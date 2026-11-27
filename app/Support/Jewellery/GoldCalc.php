<?php

namespace App\Support\Jewellery;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Composition and pricing formulas for jewellery, using exact decimals.
 *
 * Composition (all grams):
 *   net metal      = gross - stones - non-metal parts
 *   gold alloy     = entered, or net metal - (silver + copper + other + solder) when left blank
 *   fine gold      = gold alloy x purity% + solder x solder purity%   (solder is never treated as pure gold)
 *   gold-bearing   = gold alloy + solder
 *   fineness       = fine gold / net metal x 100 ; calculated karat = fineness x 24 / 100
 *   purity for value = verified purity if tested, else declared purity
 *
 * Pricing (per piece):
 *   fine   : fine gold x 24K rate/g
 *   karat  : gold alloy x karat rate/g + solder x (24K rate/g x solder purity)
 *   metals : fine gold x 24K rate/g + silver x silver rate/g
 *   + making (fixed | % of metal value | per gram of gold-bearing weight | per piece)
 *   + wastage (% of the method's gold weight, or extra grams, valued at the same rate as the gold, never twice)
 *   + stone charges + other charges - discount, then tax % on the result.
 */
class GoldCalc
{
    public const KARATS = ['24K' => '100', '22K' => '91.6667', '21K' => '87.5', '20K' => '83.3333', '18K' => '75', '14K' => '58.3333'];

    public static function purityForKarat(string $karat): ?string
    {
        if (isset(self::KARATS[$karat])) {
            return $karat === '24K' ? '100' : self::KARATS[$karat];
        }
        if (preg_match('/^(\d+(?:\.\d+)?)K$/i', $karat, $m)) {
            return (string) BigDecimal::of($m[1])->multipliedBy(100)->dividedBy(24, 4, RoundingMode::HALF_UP);
        }

        return null;
    }

    public static function karatForPurity($purity): string
    {
        return (string) Units::dec($purity)->multipliedBy(24)->dividedBy(100, 2, RoundingMode::HALF_UP);
    }

    /**
     * @param  array<string, mixed>  $in  grams for weights, % for purities
     * @return array{values: array<string,string>, warnings: string[], errors: string[]}
     */
    public static function composition(array $in): array
    {
        $d = fn ($k) => Units::dec($in[$k] ?? 0);
        $warnings = $errors = [];

        $gross = $d('gross_weight');
        $stone = $d('stone_weight');
        $nonmetal = $d('nonmetal_weight');
        $silver = $d('silver_weight');
        $copper = $d('copper_weight');
        $other = $d('other_metal_weight');
        $solder = $d('solder_weight');
        $purity = $d('gold_purity');
        $solderPurity = $d('solder_purity');
        $verified = isset($in['verified_purity']) && $in['verified_purity'] !== '' && $in['verified_purity'] !== null ? Units::dec($in['verified_purity']) : null;

        if ($gross->isLessThanOrEqualTo(0)) {
            $errors[] = 'Gross weight must be greater than zero.';
        }
        foreach (['stone_weight', 'nonmetal_weight', 'silver_weight', 'copper_weight', 'other_metal_weight', 'solder_weight'] as $k) {
            if ($d($k)->isNegative()) {
                $errors[] = str_replace('_', ' ', ucfirst($k)).' cannot be negative.';
            }
        }

        $net = $gross->minus($stone)->minus($nonmetal);
        if ($net->isNegative()) {
            $errors[] = 'Stone and non-metal weight are more than the gross weight.';
            $net = BigDecimal::zero();
        }

        $nonGoldMetals = $silver->plus($copper)->plus($other)->plus($solder);
        $alloyEntered = isset($in['gold_alloy_weight']) && $in['gold_alloy_weight'] !== '' && $in['gold_alloy_weight'] !== null;
        if ($alloyEntered) {
            $alloy = $d('gold_alloy_weight');
            $diff = $net->minus($alloy->plus($nonGoldMetals));
            if ($diff->abs()->isGreaterThan('0.001')) {
                $warnings[] = 'Metal parts ('.self::g($alloy->plus($nonGoldMetals)).' g) do not add up to the net metal weight ('.self::g($net).' g). Difference '.self::g($diff).' g.';
            }
        } else {
            $alloy = $net->minus($nonGoldMetals);
            if ($alloy->isNegative()) {
                $errors[] = 'Silver, copper, other metals and solder are more than the net metal weight.';
                $alloy = BigDecimal::zero();
            }
        }

        foreach (['gold_purity' => $purity, 'solder_purity' => $solderPurity] as $k => $v) {
            if ($v->isNegative() || $v->isGreaterThan(100)) {
                $errors[] = ucfirst(str_replace('_', ' ', $k)).' must be between 0 and 100%.';
            }
        }
        if ($alloy->isPositive() && $purity->isZero()) {
            $warnings[] = 'Gold purity is 0%. Select a karat or enter the purity.';
        }
        if ($solder->isPositive() && $solderPurity->isZero()) {
            $warnings[] = 'Solder purity not entered, so solder is counted as containing no gold.';
        }

        $effPurity = $verified ?? $purity;
        if ($verified && $verified->minus($purity)->abs()->isGreaterThan('0.5')) {
            $warnings[] = 'Verified purity ('.$verified->toScale(2, RoundingMode::HALF_UP).'%) differs from the declared purity ('.$purity->toScale(2, RoundingMode::HALF_UP).'%). Pricing uses the verified purity.';
        }

        $fine = $alloy->multipliedBy($effPurity)->dividedBy(100, 6, RoundingMode::HALF_UP)
            ->plus($solder->multipliedBy($solderPurity)->dividedBy(100, 6, RoundingMode::HALF_UP));
        $goldBearing = $alloy->plus($solder);
        $pct = fn (BigDecimal $part) => $net->isPositive() ? $part->multipliedBy(100)->dividedBy($net, 4, RoundingMode::HALF_UP) : BigDecimal::zero();
        $fineness = $pct($fine);

        return [
            'values' => [
                'gross_weight' => self::g($gross),
                'net_metal_weight' => self::g($net),
                'gold_alloy_weight' => self::g($alloy),
                'gold_bearing_weight' => self::g($goldBearing),
                'fine_gold_weight' => self::g($fine),
                'effective_purity' => (string) $effPurity->toScale(4, RoundingMode::HALF_UP),
                'calculated_purity' => (string) $fineness,
                'calculated_karat' => self::karatForPurity($fineness),
                'gold_percent' => (string) $pct($goldBearing),
                'silver_percent' => (string) $pct($silver),
                'copper_percent' => (string) $pct($copper),
                'other_percent' => (string) $pct($other),
                'solder_percent' => (string) $pct($solder),
                'metal_total' => self::g($alloy->plus($nonGoldMetals)),
            ],
            'warnings' => $warnings,
            'errors' => $errors,
        ];
    }

    /**
     * @param  array  $item     composition values + pricing defaults (making/wastage/stone/other)
     * @param  array  $rates    RateSheet::perGram() output
     * @param  array  $override optional per-line overrides
     */
    public static function price(array $item, array $rates, string $method, array $override = [], int $moneyScale = 0, $taxPercent = 0): array
    {
        $d = fn ($v) => Units::dec($v);
        $comp = self::composition($item)['values'];
        $alloy = $d($comp['gold_alloy_weight']);
        $solder = $d($item['solder_weight'] ?? 0);
        $fine = $d($comp['fine_gold_weight']);
        $goldBearing = $d($comp['gold_bearing_weight']);
        $silver = $d($item['silver_weight'] ?? 0);
        $purity = $d($comp['effective_purity']);
        $solderPurity = $d($item['solder_purity'] ?? 0);

        $rate24 = $d($rates['gold24_sell_g'] ?? 0);
        $karat = (string) ($item['karat'] ?? '');
        $karatRate = isset($rates['karat_sell_g'][$karat])
            ? $d($rates['karat_sell_g'][$karat])
            : $rate24->multipliedBy($purity)->dividedBy(100, 4, RoundingMode::HALF_UP);
        $silverRate = $d($rates['silver_sell_g'] ?? 0);

        switch ($method) {
            case 'karat':
                $metal = $alloy->multipliedBy($karatRate)
                    ->plus($solder->multipliedBy($rate24)->multipliedBy($solderPurity)->dividedBy(100, 6, RoundingMode::HALF_UP));
                $basisWeight = $alloy;
                $basisRate = $karatRate;
                $ratePerGram = $karatRate;
                break;
            case 'metals':
                $metal = $fine->multipliedBy($rate24)->plus($silver->multipliedBy($silverRate));
                $basisWeight = $fine;
                $basisRate = $rate24;
                $ratePerGram = $rate24;
                break;
            case 'fine':
            default:
                $method = 'fine';
                $metal = $fine->multipliedBy($rate24);
                $basisWeight = $fine;
                $basisRate = $rate24;
                $ratePerGram = $rate24;
        }

        $makingType = $override['making_type'] ?? $item['making_type'] ?? 'per_gram';
        $makingValue = $d($override['making_value'] ?? $item['making_value'] ?? 0);
        $making = match ($makingType) {
            'fixed', 'per_piece' => $makingValue,
            'percent' => $metal->multipliedBy($makingValue)->dividedBy(100, 6, RoundingMode::HALF_UP),
            default => $goldBearing->multipliedBy($makingValue), // per gram
        };

        $wastageType = $override['wastage_type'] ?? $item['wastage_type'] ?? 'percent';
        $wastageValue = $d($override['wastage_value'] ?? $item['wastage_value'] ?? 0);
        // Weight-type wastage is extra grams of the same gold; for fine-based methods convert to fine grams first.
        $wastageWeight = $wastageType === 'weight'
            ? ($method === 'karat' ? $wastageValue : $wastageValue->multipliedBy($purity)->dividedBy(100, 6, RoundingMode::HALF_UP))
            : $basisWeight->multipliedBy($wastageValue)->dividedBy(100, 6, RoundingMode::HALF_UP);
        $wastage = $wastageWeight->multipliedBy($basisRate);

        $stone = $d($override['stone_charges'] ?? $item['stone_charges'] ?? 0);
        $otherCh = $d($override['other_charges'] ?? $item['other_charges'] ?? 0);
        $discount = $d($override['discount'] ?? 0);

        $r = fn (BigDecimal $v) => $v->toScale($moneyScale, RoundingMode::HALF_UP);
        $metalR = $r($metal);
        $makingR = $r($making);
        $wastageR = $r($wastage);
        $beforeTax = $metalR->plus($makingR)->plus($wastageR)->plus($r($stone))->plus($r($otherCh))->minus($r($discount));
        if ($beforeTax->isNegative()) {
            $beforeTax = BigDecimal::zero();
        }
        $tax = $r($beforeTax->multipliedBy($d($taxPercent))->dividedBy(100, 6, RoundingMode::HALF_UP));
        $total = $beforeTax->plus($tax);

        $overridden = false;
        if (isset($override['final_price']) && $override['final_price'] !== '' && $override['final_price'] !== null) {
            $total = $r($d($override['final_price']));
            $overridden = true;
        }

        return [
            'method' => $method,
            'rate_per_gram' => (string) $ratePerGram->toScale(4, RoundingMode::HALF_UP),
            'gold_weight' => self::g($basisWeight),
            'fine_gold_weight' => self::g($fine),
            'metal_value' => (string) $metalR,
            'making_type' => $makingType,
            'making_value' => (string) $makingValue,
            'making_charge' => (string) $makingR,
            'wastage_type' => $wastageType,
            'wastage_value' => (string) $wastageValue,
            'wastage_weight' => self::g($wastageWeight),
            'wastage_charge' => (string) $wastageR,
            'stone_charges' => (string) $r($stone),
            'other_charges' => (string) $r($otherCh),
            'discount' => (string) $r($discount),
            'tax' => (string) $tax,
            'computed_total' => (string) $beforeTax->plus($tax),
            'line_total' => (string) $total,
            'overridden' => $overridden,
        ];
    }

    /** Old gold valuation at the 24K buying rate. */
    public static function oldGold(array $in, array $rates, int $moneyScale = 0): array
    {
        $d = fn ($v) => Units::dec($v);
        $gross = $d($in['gross_weight'] ?? 0);
        $ded = $d($in['stone_deduction'] ?? 0);
        $net = $gross->minus($ded);
        $errors = [];
        if ($gross->isLessThanOrEqualTo(0)) {
            $errors[] = 'Gross weight must be greater than zero.';
        }
        if ($net->isNegative()) {
            $errors[] = 'Deductions are more than the gross weight.';
            $net = BigDecimal::zero();
        }
        $purity = $d($in['tested_purity'] ?? 0);
        if ($purity->isNegative() || $purity->isGreaterThan(100)) {
            $errors[] = 'Purity must be between 0 and 100%.';
        }
        $fine = $net->multipliedBy($purity)->dividedBy(100, 6, RoundingMode::HALF_UP);
        $rate = isset($in['buy_rate_per_gram']) && $in['buy_rate_per_gram'] !== '' && $in['buy_rate_per_gram'] !== null
            ? $d($in['buy_rate_per_gram'])
            : $d($rates['gold24_buy_g'] ?? 0);
        $value = $fine->multipliedBy($rate)->toScale($moneyScale, RoundingMode::HALF_UP);
        $pct = $d($in['deduction_percent'] ?? 0);
        $deduction = $value->multipliedBy($pct)->dividedBy(100, 6, RoundingMode::HALF_UP)->plus($d($in['deduction_fixed'] ?? 0))->toScale($moneyScale, RoundingMode::HALF_UP);
        $final = $value->minus($deduction);
        if ($final->isNegative()) {
            $final = BigDecimal::zero();
        }

        return [
            'net_weight' => self::g($net),
            'fine_gold_weight' => self::g($fine),
            'buy_rate_per_gram' => (string) $rate->toScale(4, RoundingMode::HALF_UP),
            'value' => (string) $value,
            'deduction_amount' => (string) $deduction,
            'final_amount' => (string) $final->toScale($moneyScale, RoundingMode::HALF_UP),
            'errors' => $errors,
        ];
    }

    public static function g(BigDecimal $v): string
    {
        return (string) $v->toScale(6, RoundingMode::HALF_UP);
    }
}

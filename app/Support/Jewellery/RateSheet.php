<?php

namespace App\Support\Jewellery;

use App\Models\MetalRate;
use Brick\Math\RoundingMode;

/**
 * Turns a stored rate entry (per tola) into per-gram rates for every karat.
 * Karat rates use the shop's own override when given, otherwise 24K x karat purity.
 */
class RateSheet
{
    public static function fromRate(?MetalRate $rate, array $settings): array
    {
        $tola = Units::dec($settings['tola_g'] ?? Units::DEFAULTS['tola_g']);
        if (! $rate) {
            return ['id' => null, 'effective_at' => null, 'tola_g' => (string) $tola, 'gold24_sell_g' => '0', 'gold24_buy_g' => '0', 'silver_sell_g' => '0', 'silver_buy_g' => '0', 'karat_sell_g' => [], 'karat_buy_g' => [], 'tola' => []];
        }
        $perG = fn ($v) => (string) Units::dec($v)->dividedBy($tola, 4, RoundingMode::HALF_UP);

        $karatSell = $karatBuy = $tolaTable = [];
        foreach (GoldCalc::KARATS as $k => $p) {
            $purity = Units::dec(GoldCalc::purityForKarat($k));
            $override = $rate->karat_rates[(string) (int) $k] ?? $rate->karat_rates[$k] ?? null;
            $sellT = $override['sell'] ?? null ?: (string) Units::dec($rate->gold24_sell_tola)->multipliedBy($purity)->dividedBy(100, 2, RoundingMode::HALF_UP);
            $buyT = $override['buy'] ?? null ?: (string) Units::dec($rate->gold24_buy_tola)->multipliedBy($purity)->dividedBy(100, 2, RoundingMode::HALF_UP);
            if ($k === '24K') {
                $sellT = (string) $rate->gold24_sell_tola;
                $buyT = (string) $rate->gold24_buy_tola;
            }
            $karatSell[$k] = $perG($sellT);
            $karatBuy[$k] = $perG($buyT);
            $tolaTable[$k] = ['sell' => (string) Units::dec($sellT)->toScale(2, RoundingMode::HALF_UP), 'buy' => (string) Units::dec($buyT)->toScale(2, RoundingMode::HALF_UP), 'overridden' => (bool) $override];
        }

        return [
            'id' => $rate->id,
            'effective_at' => $rate->effective_at?->toDateTimeString(),
            'tola_g' => (string) $tola,
            'gold24_sell_g' => $perG($rate->gold24_sell_tola),
            'gold24_buy_g' => $perG($rate->gold24_buy_tola),
            'silver_sell_g' => $perG($rate->silver_sell_tola),
            'silver_buy_g' => $perG($rate->silver_buy_tola),
            'karat_sell_g' => $karatSell,
            'karat_buy_g' => $karatBuy,
            'tola' => $tolaTable + ['silver' => ['sell' => (string) $rate->silver_sell_tola, 'buy' => (string) $rate->silver_buy_tola, 'overridden' => false]],
        ];
    }
}

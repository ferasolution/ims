<?php

namespace App\Services\Jewellery;

use App\Support\Jewellery\GoldCalc;
use Illuminate\Validation\ValidationException;

/** Validates and values old gold entries (purchase or exchange). */
class OldGoldBuilder
{
    public function __construct(protected JewelleryContext $ctx) {}

    public function build(array $in, array $sheet, bool $canOverrideRate): array
    {
        $units = $this->ctx->units();
        $gross = $units->parse($in['gross_weight'] ?? 0);
        $ded = $units->parse($in['stone_deduction'] ?? 0);

        $purity = $in['tested_purity'] ?? null;
        if (($purity === null || $purity === '') && ! empty($in['karat'])) {
            $purity = GoldCalc::purityForKarat($in['karat']);
        }

        $calcIn = [
            'gross_weight' => (string) $gross,
            'stone_deduction' => (string) $ded,
            'tested_purity' => $purity ?? 0,
            'deduction_percent' => $in['deduction_percent'] ?? $this->ctx->settings()['old_gold_deduction_percent'] ?? 0,
            'deduction_fixed' => $in['deduction_fixed'] ?? 0,
        ];
        if ($canOverrideRate && isset($in['buy_rate_per_gram']) && $in['buy_rate_per_gram'] !== '') {
            $calcIn['buy_rate_per_gram'] = $in['buy_rate_per_gram'];
        }
        $r = GoldCalc::oldGold($calcIn, $sheet, $this->ctx->moneyScale());
        if ($r['errors']) {
            throw ValidationException::withMessages(['old_gold' => implode(' ', $r['errors'])]);
        }
        if ((float) $sheet['gold24_buy_g'] <= 0 && ! isset($calcIn['buy_rate_per_gram'])) {
            throw ValidationException::withMessages(['old_gold' => 'Enter today\'s gold buying rate first.']);
        }

        return [
            'description' => trim((string) ($in['description'] ?? 'Old gold')) ?: 'Old gold',
            'gross_weight' => (string) $gross,
            'stone_deduction' => (string) $ded,
            'net_weight' => $r['net_weight'],
            'karat' => $in['karat'] ?? null,
            'tested_purity' => (string) $purity,
            'fine_gold_weight' => $r['fine_gold_weight'],
            'buy_rate_per_gram' => $r['buy_rate_per_gram'],
            'value' => $r['value'],
            'deduction_percent' => (string) $calcIn['deduction_percent'],
            'deduction_amount' => $r['deduction_amount'],
            'final_amount' => $r['final_amount'],
            'entered_weights' => ['gross_weight' => $in['gross_weight'] ?? null, 'stone_deduction' => $in['stone_deduction'] ?? null],
        ];
    }
}

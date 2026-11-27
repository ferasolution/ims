<?php

namespace Tests\Unit;

use App\Support\Jewellery\GoldCalc;
use App\Support\Jewellery\Units;
use PHPUnit\Framework\TestCase;

class GoldCalcTest extends TestCase
{
    public function test_units_convert_exactly(): void
    {
        $u = new Units;
        $this->assertSame('11.663800', (string) $u->toGrams('1', 'tola'));
        $this->assertSame('0.121500', (string) $u->toGrams('1', 'ratti'));
        // 1 tola 2 masha 3 ratti = 11.6638 + 1.944 + 0.3645
        $this->assertSame('13.972300', (string) $u->parse(['tola' => 1, 'masha' => 2, 'ratti' => 3]));
        $this->assertSame('2.5000', (string) $u->fromGrams('29.1595', 'tola'));
    }

    public function test_karat_purity(): void
    {
        $this->assertSame('100', GoldCalc::purityForKarat('24K'));
        $this->assertSame('91.6667', GoldCalc::purityForKarat('22K'));
        $this->assertSame('22.00', GoldCalc::karatForPurity('91.6667'));
    }

    public function test_composition_keeps_solder_separate(): void
    {
        $r = GoldCalc::composition([
            'gross_weight' => '10', 'stone_weight' => '1', 'solder_weight' => '0.2', 'solder_purity' => '75', 'gold_purity' => '91.6667',
        ]);
        $this->assertSame([], $r['errors']);
        $v = $r['values'];
        $this->assertSame('9.000000', $v['net_metal_weight']);
        $this->assertSame('8.800000', $v['gold_alloy_weight']); // net minus solder
        // 8.8 x 91.6667% = 8.066670 ; 0.2 x 75% = 0.15
        $this->assertSame('8.216670', $v['fine_gold_weight']);
        $this->assertSame('91.2963', $v['calculated_purity']);
    }

    public function test_composition_warns_when_parts_do_not_add_up(): void
    {
        $r = GoldCalc::composition(['gross_weight' => '5', 'gold_alloy_weight' => '4', 'silver_weight' => '0.5', 'gold_purity' => '87.5']);
        $this->assertNotEmpty($r['warnings']);
        $this->assertSame([], $r['errors']);

        $bad = GoldCalc::composition(['gross_weight' => '2', 'stone_weight' => '3']);
        $this->assertNotEmpty($bad['errors']);
    }

    public function test_verified_purity_wins_for_valuation(): void
    {
        $r = GoldCalc::composition(['gross_weight' => '10', 'gold_purity' => '91.6667', 'verified_purity' => '90']);
        $this->assertSame('9.000000', $r['values']['fine_gold_weight']);
    }

    public function test_pricing_fine_method(): void
    {
        $item = ['gross_weight' => '11.6638', 'gold_purity' => '100', 'karat' => '24K', 'making_type' => 'per_gram', 'making_value' => '1000', 'wastage_type' => 'percent', 'wastage_value' => '0'];
        $rates = ['gold24_sell_g' => '40000', 'karat_sell_g' => [], 'silver_sell_g' => '0'];
        $p = GoldCalc::price($item, $rates, 'fine', [], 0, 0);
        $this->assertSame('466552', $p['metal_value']); // 11.6638 x 40000
        $this->assertSame('11664', $p['making_charge']); // 11.6638 x 1000
        $this->assertSame('478216', $p['line_total']);
    }

    public function test_wastage_is_not_double_counted(): void
    {
        $item = ['gross_weight' => '10', 'gold_purity' => '91.6667', 'karat' => '22K', 'making_type' => 'fixed', 'making_value' => '0', 'wastage_type' => 'percent', 'wastage_value' => '5'];
        $rates = ['gold24_sell_g' => '40000', 'karat_sell_g' => [], 'silver_sell_g' => '0'];
        $p = GoldCalc::price($item, $rates, 'fine', [], 0, 0);
        // fine 9.166670 g, wastage 5% of fine = 0.458334 g at 24K rate
        $this->assertSame('366667', $p['metal_value']);
        $this->assertSame('18333', $p['wastage_charge']);
    }

    public function test_old_gold_valuation(): void
    {
        $r = GoldCalc::oldGold(['gross_weight' => '10', 'stone_deduction' => '0.5', 'tested_purity' => '87.5', 'deduction_percent' => '2'], ['gold24_buy_g' => '38000'], 0);
        $this->assertSame('8.312500', $r['fine_gold_weight']);
        $this->assertSame('315875', $r['value']);
        $this->assertSame('6318', $r['deduction_amount']);
        $this->assertSame('309557', $r['final_amount']);
    }
}

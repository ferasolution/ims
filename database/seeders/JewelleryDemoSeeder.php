<?php

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Customer;
use App\Models\JwItem;
use App\Models\LedgerEntry;
use App\Models\MetalRate;
use App\Models\OldGold;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\DocumentNumber;
use App\Services\Jewellery\JewellerySaleService;
use App\Services\Jewellery\OldGoldBuilder;
use App\Services\TenantProvisioner;
use App\Support\Jewellery\GoldCalc;
use App\Support\Jewellery\RateSheet;
use App\Support\Tenancy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * "Al-Noor Jewellers", Karachi. 4 branches: Saddar (main, open) and 3 locked branches.
 * 30 days of gold rates, ~45 pieces with full composition, invoices with old gold exchange, old gold purchases.
 */
class JewelleryDemoSeeder extends Seeder
{
    public const SLUG = 'al-noor-jewellers';

    public function run(): void
    {
        mt_srand(786);
        $tenancy = app(Tenancy::class);
        $previousTz = date_default_timezone_get();
        date_default_timezone_set('Asia/Karachi');

        foreach (Tenant::where('slug', self::SLUG)->get() as $old) {
            $old->delete();
        }
        User::whereIn('email', ['owner@alnoor.demo', 'manager@alnoor.demo', 'cashier@alnoor.demo', 'stock@alnoor.demo'])->delete();

        $res = app(TenantProvisioner::class)->provision(
            ['name' => 'Al-Noor Jewellers', 'slug' => self::SLUG, 'phone' => '+92 21 3567 8900', 'email' => 'info@alnoorjewellers.demo', 'address' => 'Shop 12, Zaibunnisa Street, Saddar, Karachi', 'branch_name' => 'Saddar (Main)'],
            ['name' => 'Imran Qureshi', 'email' => 'owner@alnoor.demo', 'password' => 'password', 'phone' => '0300-2245511'],
            Plan::where('slug', 'enterprise')->first() ?? Plan::orderByDesc('price_monthly')->first(),
            'active',
            'jewellery',
        );
        $tenant = $res['tenant'];
        $tenancy->set($tenant);
        $main = $res['branch'];
        $main->update(['code' => 'SDR', 'phone' => '+92 21 3567 8900']);
        foreach ([['Tariq Road', 'TRQ', 'Tariq Road, PECHS Block 2, Karachi'], ['Clifton', 'CLF', 'Boat Basin, Block 5, Clifton, Karachi'], ['Gulshan-e-Iqbal', 'GSH', 'Block 13-D, Gulshan-e-Iqbal, Karachi']] as [$n, $c, $a]) {
            Branch::create(['name' => $n, 'code' => $c, 'address' => $a, 'is_active' => true, 'is_locked' => true]);
        }

        $owner = $res['admin'];
        $staff = [$owner->id];
        foreach ([['Faisal Ahmed', 'manager@alnoor.demo', 'manager'], ['Ayesha Khan', 'cashier@alnoor.demo', 'staff'], ['Bilal Hussain', 'stock@alnoor.demo', 'inventory']] as [$name, $email, $role]) {
            $u = User::create(['tenant_id' => $tenant->id, 'role_id' => $res['roles'][$role]->id, 'branch_id' => $main->id, 'name' => $name, 'email' => $email, 'password' => 'password', 'phone' => '0321-'.mt_rand(1000000, 9999999)]);
            if ($role !== 'inventory') {
                $staff[] = $u->id;
            }
        }

        // 30 days of rates (per tola). Buying rate is a little below selling.
        $rates = [];
        $sell = 452000;
        for ($d = 30; $d >= 0; $d--) {
            $sell += mt_rand(-2500, 2800);
            $sell = (int) (round($sell / 100) * 100);
            $rates[$d] = MetalRate::create([
                'user_id' => $owner->id,
                'effective_at' => now()->subDays($d)->setTime(10, mt_rand(0, 30)),
                'gold24_sell_tola' => $sell,
                'gold24_buy_tola' => $sell - 3500,
                'silver_sell_tola' => 5400 + mt_rand(-150, 150),
                'silver_buy_tola' => 5150 + mt_rand(-150, 150),
                'karat_rates' => null,
                'note' => $d === 0 ? 'Sarafa association rate' : null,
            ]);
        }

        $cats = Category::pluck('id', 'name');
        $suppliers = [];
        foreach ([['Haroon Karigar Works', 'Haroon Ali', 'Sarafa Bazaar, Karachi'], ['Madina Jewellery Manufacturers', 'Usman Madni', 'Jodia Bazaar, Karachi'], ['Al-Habib Bullion', 'Sohail Habib', 'Saddar, Karachi'], ['Lahore Kundan House', 'Tariq Mehmood', 'Anarkali, Lahore']] as [$co, $n, $a]) {
            $suppliers[] = Supplier::create(['company' => $co, 'name' => $n, 'phone' => '0300-'.mt_rand(1000000, 9999999), 'address' => $a]);
        }

        // name, category, gross range, karat, stone range, solder range, making type, making range, wastage %, stone charges range
        $templates = [
            ['Ladies Ring Plain', 'Rings', [3.2, 5.5], '22K', [0, 0], [0.03, 0.08], 'per_gram', [1800, 2500], 0, [0, 0]],
            ['Ladies Ring with Zircon', 'Rings', [3.5, 6.2], '21K', [0.25, 0.6], [0.04, 0.09], 'per_gram', [2200, 3000], 0, [1500, 4000]],
            ['Gents Ring Agate', 'Rings', [6.5, 11.0], '21K', [1.2, 2.4], [0.05, 0.12], 'per_gram', [1800, 2400], 0, [2500, 6000]],
            ['Gold Chain Box Link', 'Gold Chains', [8.0, 20.0], '22K', [0, 0], [0.12, 0.35], 'per_gram', [1200, 1600], 2, [0, 0]],
            ['Gold Chain Rope', 'Gold Chains', [12.0, 30.0], '21K', [0, 0], [0.2, 0.5], 'per_gram', [1300, 1700], 3, [0, 0]],
            ['Bridal Necklace Kundan', 'Necklaces', [38.0, 70.0], '22K', [6.0, 14.0], [0.8, 1.6], 'per_gram', [3000, 4200], 0, [25000, 60000]],
            ['Choker Necklace', 'Necklaces', [25.0, 40.0], '21K', [2.0, 5.0], [0.5, 1.0], 'per_gram', [2600, 3400], 0, [12000, 25000]],
            ['Bangles Pair Plain', 'Bangles', [20.0, 35.0], '22K', [0, 0], [0.2, 0.4], 'per_gram', [1400, 1900], 0, [0, 0]],
            ['Kangan Bangles Carved', 'Bangles', [28.0, 46.0], '21K', [0, 0], [0.4, 0.8], 'per_gram', [2000, 2800], 0, [0, 0]],
            ['Ladies Bracelet', 'Bracelets', [7.0, 14.0], '21K', [0, 0.8], [0.1, 0.25], 'per_gram', [1800, 2400], 0, [0, 3000]],
            ['Jhumka Earrings', 'Earrings', [6.0, 12.0], '22K', [0.3, 1.2], [0.1, 0.2], 'per_gram', [2400, 3200], 0, [2000, 6000]],
            ['Tops Earrings', 'Earrings', [1.8, 3.5], '21K', [0, 0.2], [0.03, 0.06], 'fixed', [3500, 6000], 0, [0, 1500]],
            ['Pendant Allah Name', 'Pendants', [2.0, 4.5], '22K', [0, 0], [0.03, 0.06], 'fixed', [3000, 5000], 0, [0, 0]],
            ['Locket Heart', 'Lockets', [3.0, 6.0], '21K', [0, 0.4], [0.05, 0.1], 'per_gram', [2000, 2600], 0, [0, 2000]],
            ['Nose Pin Stone', 'Nose Pins', [0.4, 0.9], '18K', [0.05, 0.12], [0.01, 0.02], 'per_piece', [1500, 2500], 0, [800, 2000]],
            ['Bridal Set (Necklace, Earrings, Tikka)', 'Jewellery Sets', [60.0, 95.0], '22K', [8.0, 16.0], [1.2, 2.2], 'per_gram', [3200, 4500], 0, [40000, 90000]],
            ['Payal Anklets Pair', 'Anklets', [10.0, 18.0], '21K', [0, 0], [0.2, 0.4], 'per_gram', [1500, 2000], 0, [0, 0]],
            ['Baby Bracelet (Kara)', "Children's Jewellery", [3.0, 6.0], '22K', [0, 0], [0.04, 0.08], 'per_gram', [1600, 2200], 0, [0, 0]],
            ['Diamond Cut Ring 18K', 'Rings', [2.8, 4.8], '18K', [0.2, 0.5], [0.03, 0.06], 'per_gram', [2800, 3800], 0, [6000, 15000]],
        ];
        $rnd = fn ($a, $b, $dp = 3) => round($a + (mt_rand() / mt_getrandmax()) * ($b - $a), $dp);

        $items = [];
        $n = 0;
        foreach ($templates as $ti => $t) {
            $count = $ti < 5 ? 4 : ($ti % 3 === 0 ? 1 : 2);
            for ($k = 0; $k < $count; $k++) {
                [$name, $cat, $g, $karat, $st, $so, $mt, $mr, $wst, $sc] = $t;
                $gross = $rnd($g[0], $g[1]);
                $stone = $rnd($st[0], $st[1]);
                $solder = $rnd($so[0], $so[1]);
                $purity = GoldCalc::purityForKarat($karat);
                $entry = now()->subDays(mt_rand(31, 120));
                $data = [
                    'gross_weight' => (string) $gross, 'stone_weight' => (string) $stone, 'nonmetal_weight' => '0', 'gold_alloy_weight' => null,
                    'silver_weight' => '0', 'copper_weight' => '0', 'other_metal_weight' => '0', 'solder_weight' => (string) $solder,
                    'gold_purity' => $purity, 'solder_purity' => '75', 'karat' => $karat,
                ];
                $comp = GoldCalc::composition($data);
                $v = $comp['values'];
                $making = $mt === 'per_gram' ? round($rnd($mr[0], $mr[1], 0) / 50) * 50 : round($rnd($mr[0], $mr[1], 0) / 100) * 100;
                $stoneCh = $sc[1] > 0 ? round($rnd($sc[0], $sc[1], 0) / 500) * 500 : 0;
                $rate24g = 445000 / 11.6638;
                $cost = round((float) $v['fine_gold_weight'] * $rate24g + ($mt === 'per_gram' ? $making * (float) $v['gold_bearing_weight'] * 0.55 : $making * 0.55) + $stoneCh * 0.6, -1);
                $n++;
                $items[] = JwItem::create([
                    'branch_id' => $main->id,
                    'category_id' => $cats[$cat] ?? null,
                    'supplier_id' => $suppliers[$n % count($suppliers)]->id,
                    'created_by' => $res['roles']['inventory']->users()->value('id') ?? $owner->id,
                    'item_code' => DocumentNumber::next(JwItem::class, 'item_code', 'JW'),
                    'name' => $name,
                    'design_no' => 'D-'.(100 + $ti).'-'.($k + 1),
                    'entry_date' => $entry->toDateString(),
                    'status' => 'available',
                    'gross_weight' => $data['gross_weight'],
                    'stone_weight' => $data['stone_weight'],
                    'nonmetal_weight' => 0,
                    'net_metal_weight' => $v['net_metal_weight'],
                    'gold_alloy_weight' => $v['gold_alloy_weight'],
                    'karat' => $karat,
                    'gold_purity' => $purity,
                    'verified_purity' => mt_rand(1, 4) === 1 ? round((float) $purity - $rnd(0, 0.4, 2), 2) : null,
                    'solder_weight' => $data['solder_weight'],
                    'solder_purity' => 75,
                    'fine_gold_weight' => $v['fine_gold_weight'],
                    'calculated_purity' => $v['calculated_purity'],
                    'entered_weights' => ['gross_weight' => ['value' => (string) $gross, 'unit' => 'g']],
                    'warnings' => $comp['warnings'] ?: null,
                    'making_type' => $mt,
                    'making_value' => $making,
                    'wastage_type' => 'percent',
                    'wastage_value' => $wst,
                    'stone_charges' => $stoneCh,
                    'other_charges' => 0,
                    'purchase_cost' => $cost,
                    'purchase_ref' => 'PB-'.mt_rand(1000, 9999),
                    'notes' => $stone > 0 ? 'Stones set by karigar, weight measured separately.' : null,
                    'created_at' => $entry,
                    'updated_at' => $entry,
                ]);
            }
        }
        // Recompute with the verified purity where one was set
        foreach ($items as $it) {
            if ($it->verified_purity !== null) {
                $c = GoldCalc::composition($it->calcInput())['values'];
                $it->update(['fine_gold_weight' => $c['fine_gold_weight'], 'calculated_purity' => $c['calculated_purity']]);
            }
        }

        $customers = [];
        foreach ([
            ['Sana Malik', '0321-4567890', 'DHA Phase 6, Karachi'], ['Muhammad Asif', '0300-9876543', 'North Nazimabad, Karachi'], ['Fatima Zahra', '0333-1122334', 'Gulistan-e-Johar, Karachi'],
            ['Ahmed Raza', '0345-6677889', 'PECHS, Karachi'], ['Rabia Siddiqui', '0312-2233445', 'Bahadurabad, Karachi'], ['Kashif Mehmood', '0301-5566778', 'Korangi, Karachi'],
            ['Nadia Hussain', '0322-8899001', 'Clifton Block 2, Karachi'], ['Zubair Shaikh', '0334-4455667', 'Malir Cantt, Karachi'], ['Hina Javed', '0315-7788990', 'Gulshan Block 7, Karachi'],
            ['Tariq Aziz', '0300-1212121', 'Saddar, Karachi'], ['Mehwish Ali', '0323-3434343', 'Defence View, Karachi'], ['Usman Ghani', '0346-5656565', 'Federal B Area, Karachi'],
            ['Saima Pervaiz', '0311-7878787', 'Shah Faisal Colony, Karachi'], ['Adnan Khan', '0302-9090909', 'Model Colony, Karachi'], ['Bushra Iqbal', '0335-1313131', 'Nazimabad No. 3, Karachi'],
        ] as [$nm, $ph, $ad]) {
            $customers[] = Customer::create(['name' => $nm, 'phone' => $ph, 'address' => $ad]);
        }

        $sales = app(JewellerySaleService::class);
        $ogBuilder = app(OldGoldBuilder::class);
        $available = collect($items)->shuffle()->values();
        $pick = function (int $count) use (&$available) {
            $chosen = $available->take($count);
            $available = $available->slice($count)->values();

            return $chosen;
        };

        $schedule = [25, 23, 21, 20, 18, 16, 15, 13, 12, 10, 9, 8, 6, 5, 4, 3, 2, 1, 1, 0, 0, 0];
        foreach ($schedule as $i => $daysAgo) {
            $at = now()->subDays($daysAgo)->setTime(mt_rand(11, 20), mt_rand(0, 59));
            if ($at->isFuture()) {
                $at = now()->subMinutes(mt_rand(5, 90));
            }
            $rate = $rates[$daysAgo];
            $pieces = $pick(mt_rand(1, 100) <= 70 ? 1 : 2);
            if ($pieces->isEmpty()) {
                break;
            }
            $walkIn = mt_rand(1, 100) <= 25;
            $customer = $walkIn ? null : $customers[array_rand($customers)];
            $sheet = RateSheet::fromRate($rate, $tenant->allSettings());

            $lines = $pieces->map(fn ($p) => ['id' => $p->id, 'overrides' => mt_rand(1, 100) <= 15 ? ['discount' => 2000, 'reason' => 'Regular customer discount'] : []])->all();
            $old = [];
            if ($customer && mt_rand(1, 100) <= 35) {
                $old[] = ['description' => ['Old bangle', 'Broken chain', 'Old ring', 'Old earrings pair'][mt_rand(0, 3)], 'gross_weight' => ['value' => (string) $rnd(4, 18), 'unit' => 'g'], 'stone_deduction' => ['value' => (string) $rnd(0, 0.5), 'unit' => 'g'], 'karat' => mt_rand(0, 1) ? '21K' : '22K', 'tested_purity' => (string) $rnd(85, 91, 2), 'deduction_percent' => 2];
            }
            $q = $sales->quote(['items' => $lines, 'old_gold' => $old, 'customer_id' => $customer?->id, 'rate_id' => $rate->id], true, true);
            $payable = (float) (string) $q['payable'];
            $payments = [];
            if ($payable > 0) {
                $partial = $customer && mt_rand(1, 100) <= 30;
                $amount = $partial ? round($payable * $rnd(0.4, 0.8, 2), -3) : $payable;
                $method = ['cash', 'cash', 'bank', 'card'][mt_rand(0, 3)];
                if (! $partial && $method === 'cash' && $payable > 300000 && mt_rand(0, 1)) {
                    $payments = [['method' => 'cash', 'amount' => round($payable * 0.5, -3)], ['method' => 'bank', 'amount' => $payable - round($payable * 0.5, -3)]];
                } else {
                    $payments = [['method' => $method, 'amount' => $amount]];
                }
            }
            $sales->create([
                'branch_id' => $main->id, 'customer_id' => $customer?->id, 'rate_id' => $rate->id, 'items' => $lines, 'old_gold' => $old,
                'payments' => $payments, 'refund_settlement' => $customer ? 'credit' : 'cash', 'invoice_date' => $at, 'user_id' => $staff[array_rand($staff)],
                'request_id' => 'seed-'.$i,
            ], true, true);
        }

        // Standalone old gold purchases
        foreach ([22, 17, 11, 7, 3, 0] as $daysAgo) {
            $at = now()->subDays($daysAgo)->setTime(mt_rand(11, 19), mt_rand(0, 59));
            if ($at->isFuture()) {
                $at = now()->subMinutes(mt_rand(5, 60));
            }
            $sheet = RateSheet::fromRate($rates[$daysAgo], $tenant->allSettings());
            $customer = $customers[array_rand($customers)];
            $settle = mt_rand(1, 100) <= 70 ? 'cash' : 'credit';
            $built = $ogBuilder->build(['description' => ['Old necklace', 'Old bangles pair', 'Gold coin', 'Old kara'][mt_rand(0, 3)], 'gross_weight' => ['value' => (string) $rnd(5, 25), 'unit' => 'g'], 'stone_deduction' => ['value' => '0', 'unit' => 'g'], 'karat' => '21K', 'tested_purity' => (string) $rnd(84, 89, 2), 'deduction_percent' => 2], $sheet, true);
            $og = OldGold::create($built + [
                'branch_id' => $main->id, 'customer_id' => $customer->id, 'user_id' => $owner->id,
                'reference' => DocumentNumber::next(OldGold::class, 'reference', 'OG'), 'received_at' => $at, 'type' => 'purchase', 'settlement' => $settle,
                'cash_paid' => $settle === 'cash' ? $built['final_amount'] : 0, 'rate_snapshot' => $sheet, 'created_at' => $at, 'updated_at' => $at,
            ]);
            if ($settle === 'cash') {
                Payment::create(['payable_type' => OldGold::class, 'payable_id' => $og->id, 'user_id' => $owner->id, 'amount' => '-'.$built['final_amount'], 'method' => 'cash', 'paid_on' => $at->toDateString(), 'note' => 'Old gold purchased']);
            }
            LedgerEntry::create(['party_type' => 'customer', 'party_id' => $customer->id, 'entry_date' => $at, 'type' => 'old_gold', 'reference' => $og->reference, 'source_type' => OldGold::class, 'source_id' => $og->id, 'debit' => 0, 'credit' => $built['final_amount'], 'note' => 'Old gold purchased from customer', 'user_id' => $owner->id]);
            if ($settle === 'cash') {
                LedgerEntry::create(['party_type' => 'customer', 'party_id' => $customer->id, 'entry_date' => $at, 'type' => 'cash_out', 'reference' => $og->reference, 'source_type' => OldGold::class, 'source_id' => $og->id, 'debit' => $built['final_amount'], 'credit' => 0, 'note' => 'Paid in cash', 'user_id' => $owner->id]);
            }
        }

        // A few pieces reserved or at the workshop
        foreach ($available->take(3)->values() as $i => $it) {
            $status = $i < 2 ? 'reserved' : 'repair';
            $it->update(['status' => $status]);
            AuditLog::create(['user_id' => $owner->id, 'action' => 'item.status', 'subject_type' => JwItem::class, 'subject_id' => $it->id, 'summary' => "Status available to {$status}: ".($status === 'reserved' ? 'Advance taken, customer collecting Friday' : 'Clasp repair at karigar')]);
        }

        $tenancy->set(null);
        date_default_timezone_set($previousTz);
    }
}

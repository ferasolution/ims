<?php

namespace Database\Seeders;

use App\Models\Account;
use App\Models\AccountEntry;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\DoctorPayout;
use App\Models\Drawing;
use App\Models\Expense;
use App\Models\Partner;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\Transfer;
use App\Models\Unit;
use App\Models\User;
use App\Observers\AuditObserver;
use App\Services\AccountService;
use App\Services\DocumentNumber;
use App\Services\Pharmacy\ClinicService;
use App\Services\SaleService;
use App\Services\StockService;
use App\Services\TenantProvisioner;
use App\Support\Tenancy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * "Friends Homoeo Store" - homoeopathic medicine shop with a clinic / dispensary.
 * Login: admin@friendshomoeo.com / Friends@4271 (other demo staff use the same password).
 */
class PharmacyDemoSeeder extends Seeder
{
    public const SLUG = 'friends-homoeo';

    public const PASSWORD = 'Friends@4271';

    protected StockService $stock;

    public function run(): void
    {
        mt_srand(4271);
        AuditObserver::$muted = true;
        $tenancy = app(Tenancy::class);
        $prevTz = date_default_timezone_get();
        date_default_timezone_set('Asia/Karachi');
        $this->stock = app(StockService::class);

        foreach (Tenant::where('slug', self::SLUG)->get() as $old) {
            $old->delete();
        }
        $emails = ['admin@friendshomoeo.com', 'manager@friendshomoeo.com', 'counter@friendshomoeo.com', 'dr.ahmed@friendshomoeo.com', 'dr.sana@friendshomoeo.com', 'clinic@friendshomoeo.com'];
        User::whereIn('email', $emails)->delete();

        $res = app(TenantProvisioner::class)->provision(
            ['name' => 'Friends Homoeo Store', 'slug' => self::SLUG, 'phone' => '021-36611991', 'email' => 'tahahussain830.th@gmail.com',
                'address' => 'Shop # 6, 5C, Street # 1, Jinnah Women University, Opp. Matric Board Office, North Nazimabad, Karachi', 'branch_name' => 'Friends Homoeo Store', 'clinic_name' => 'Friends Clinic / Dispensary'],
            ['name' => 'H/Dr. Taha Hussain', 'email' => 'admin@friendshomoeo.com', 'password' => self::PASSWORD, 'phone' => '0337-4000094'],
            Plan::where('slug', 'business')->first() ?? Plan::orderBy('sort')->first(),
            'active',
            'pharmacy',
        );
        $tenant = $res['tenant'];
        $tenancy->set($tenant);
        $shop = $res['branch'];
        $clinic = $res['clinic'];
        $roles = $res['roles'];
        $owner = $res['admin'];
        $tenant->update(['settings' => array_merge($tenant->allSettings(), [
            'shop_whatsapp' => '03001234567',
            'recurring_expenses' => [
                ['name' => 'Shop rent', 'amount' => 60000, 'branch' => 'shop'],
                ['name' => 'Clinic rent', 'amount' => 35000, 'branch' => 'clinic'],
                ['name' => 'Staff salaries', 'amount' => 95000, 'branch' => 'both'],
            ],
        ])]);

        $mkUser = fn ($name, $email, $role, $branch) => User::create(['tenant_id' => $tenant->id, 'role_id' => $roles[$role]->id, 'branch_id' => $branch->id, 'name' => $name, 'email' => $email, 'password' => self::PASSWORD, 'phone' => '0321-'.mt_rand(1000000, 9999999)]);
        $manager = $mkUser('Kamran Akhtar', 'manager@friendshomoeo.com', 'manager', $shop);
        $cashier = $mkUser('Bilal Ahmed', 'counter@friendshomoeo.com', 'staff', $shop);
        $drAhmedUser = $mkUser('Dr. Ahmed Raza', 'dr.ahmed@friendshomoeo.com', 'doctor', $clinic);
        $drSanaUser = $mkUser('Dr. Sana Iqbal', 'dr.sana@friendshomoeo.com', 'doctor', $clinic);
        $dispenser = $mkUser('Usman Ali', 'clinic@friendshomoeo.com', 'dispenser', $clinic);

        $drAhmed = Doctor::create(['user_id' => $drAhmedUser->id, 'name' => 'Dr. Ahmed Raza', 'qualification' => 'DHMS, RHMP', 'phone' => '0333-4455667', 'fee' => 600]);
        $drSana = Doctor::create(['user_id' => $drSanaUser->id, 'name' => 'Dr. Sana Iqbal', 'qualification' => 'DHMS', 'phone' => '0345-7788990', 'fee' => 500]);

        $accounts = Account::pluck('id', 'type');
        Account::where('type', 'cash')->update(['opening_balance' => 50000]);
        Account::where('type', 'bank')->update(['name' => 'Meezan Bank', 'account_no' => '0112-0104567890', 'opening_balance' => 400000]);
        Partner::where('role', 'owner')->update(['name' => 'H/Dr. Taha Hussain', 'phone' => '0337-4000094']);

        $suppliers = [
            'bm' => Supplier::create(['company' => 'BM Homoeo Pharma', 'name' => 'Sales Office', 'phone' => '0300-1112233', 'address' => 'Lahore']),
            'masood' => Supplier::create(['company' => 'Masood Pharma Distributors', 'name' => 'Imran Masood', 'phone' => '0321-2223344', 'address' => 'Lahore']),
            'german' => Supplier::create(['company' => 'German Homoeo Importers', 'name' => 'Faisal Khan', 'phone' => '0333-3334455', 'address' => 'Karachi']),
            'local' => Supplier::create(['company' => 'Local Market (Urdu Bazar)', 'name' => 'Local Market', 'phone' => '0300-4445566', 'address' => 'Urdu Bazar, Lahore', 'is_local' => true]),
        ];

        $cats = \App\Models\Category::pluck('id', 'name');
        $units = Unit::pluck('id', 'short_name');
        // name, potency, form, category, supplier, unit, pack, loose unit, cost, price, loose price, alert, reorder, demand
        $catalog = [];
        foreach (['Arnica Montana', 'Belladonna', 'Nux Vomica', 'Rhus Toxicodendron', 'Bryonia Alba', 'Pulsatilla', 'Sulphur', 'Calcarea Carbonica', 'Lycopodium', 'Natrum Muriaticum', 'Arsenicum Album', 'Thuja Occidentalis', 'Ignatia Amara', 'Gelsemium', 'Chamomilla'] as $i => $n) {
            foreach (['30', '200'] as $pot) {
                $catalog[] = [$n, $pot, 'Dilution', 'Dilutions', $i % 2 ? 'bm' : 'german', 'btl', 30, 'ml', $pot === '30' ? 165 : 190, $pot === '30' ? 280 : 320, 12, 4, 10, $pot === '30' ? 5 : 3];
            }
        }
        foreach ([['Berberis Vulgaris', 520, 780], ['Crataegus Oxyacantha', 480, 720], ['Alfalfa', 360, 550], ['Avena Sativa', 450, 680], ['Rauwolfia Serpentina', 500, 760], ['Calendula Officinalis', 390, 590], ['Passiflora Incarnata', 470, 700]] as [$n, $c, $p]) {
            $catalog[] = [$n, 'Q', 'Mother Tincture', 'Mother Tinctures (Q)', 'german', 'btl', 30, 'ml', $c, $p, 30, 3, 6, 3];
        }
        foreach (['Calcarea Phos', 'Ferrum Phos', 'Kali Phos', 'Kali Mur', 'Magnesia Phos', 'Natrum Mur', 'Natrum Phos', 'Silicea'] as $n) {
            $catalog[] = [$n, '6X', 'Biochemic Tablets', 'Biochemic Tablets', 'masood', 'btl', 200, 'tab', 260, 420, 3, 4, 10, 3];
        }
        foreach (['BC-1 Anaemia', 'BC-4 Colds', 'BC-6 Cough', 'BC-12 Diarrhoea', 'BC-21 Rheumatism', 'BC-28 General Tonic'] as $n) {
            $catalog[] = [$n, '', 'Bio Combination', 'Bio Combinations', 'masood', 'btl', 200, 'tab', 240, 390, 3, 3, 8, 2];
        }
        foreach ([
            ['Alfalfa Malt Tonic 450ml', 'Drops & Syrups', 'bm', 'btl', 410, 650, 2], ['Homoeo Cough Syrup 120ml', 'Drops & Syrups', 'bm', 'btl', 210, 340, 3],
            ['Calendula Ointment 25g', 'Ointments & Creams', 'german', 'tube', 230, 380, 2], ['Arnica Hair Oil 100ml', 'Cosmetics & Oils', 'masood', 'btl', 280, 450, 2],
            ['Blank Globules No.40 450g', 'Globules & Blank Pills', 'local', 'pk', 380, 600, 1], ['Sugar of Milk 450g', 'Globules & Blank Pills', 'local', 'pk', 420, 650, 1],
            ['Five Phos Tablets', 'Patent Medicines', 'masood', 'btl', 300, 480, 2], ['Rescue Remedy Drops 20ml', 'Bach Flower', 'german', 'btl', 900, 1350, 1],
        ] as [$n, $cat, $sup, $u, $c, $p, $d]) {
            $catalog[] = [$n, '', 'Patent', $cat, $sup, $u, 1, null, $c, $p, 0, 3, 6, $d];
        }

        $products = [];
        foreach ($catalog as $k => [$name, $pot, $form, $cat, $sup, $unit, $pack, $looseUnit, $cost, $price, $loosePrice, $alert, $reorder, $demand]) {
            $code = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $name), 0, 4)).($pot ?: 'P').'-'.str_pad((string) ($k + 1), 3, '0', STR_PAD_LEFT);
            $products[] = ['m' => Product::create([
                'name' => $name, 'potency' => $pot ?: null, 'form' => $form, 'manufacturer' => $suppliers[$sup]->company,
                'category_id' => $cats[$cat] ?? null, 'unit_id' => $units[$unit] ?? null, 'supplier_id' => $suppliers[$sup]->id,
                'sku' => $code, 'barcode' => '899'.str_pad((string) (100000000 + $k * 7919), 9, '0', STR_PAD_LEFT), 'barcode_type' => 'CODE128',
                'cost_price' => $cost, 'price' => $price, 'tax_rate' => 0, 'alert_quantity' => $alert, 'reorder_quantity' => $reorder,
                'pack_size' => $pack, 'loose_unit' => $looseUnit, 'loose_price' => $loosePrice, 'allow_loose' => (bool) $looseUnit, 'is_active' => true,
            ]), 'demand' => $demand, 'sup' => $sup];
        }

        $start = now()->subDays(75)->setTime(11, 0);
        // Opening purchases per supplier with batches (a few close to expiry for alerts)
        $bySup = collect($products)->groupBy('sup');
        foreach ($bySup as $sup => $list) {
            $lines = [];
            foreach ($list->values() as $i => $p) {
                $qty = $p['demand'] * 6 + mt_rand(4, 10);
                $exp = match (true) {
                    $i % 17 === 3 => now()->subDays(mt_rand(5, 40)),      // already expired
                    $i % 9 === 4 => now()->addDays(mt_rand(15, 85)),        // expiring soon
                    default => now()->addMonths(mt_rand(14, 48)),
                };
                $lines[] = [$p['m'], $qty, strtoupper(substr($sup, 0, 2)).now()->subMonths(mt_rand(2, 10))->format('ym').'-'.chr(65 + $i % 6), $exp->copy()->subYears(3)->toDateString(), $exp->toDateString()];
            }
            $this->purchase($shop, $suppliers[$sup], $start, $lines, 0.6);
        }

        // Customers with codes and loyalty discounts
        $customers = [];
        foreach ([
            ['Muhammad Imran', '0300-5551234', 5], ['Ayesha Siddiqa', '0321-5552345', 0], ['Hafiz Usman', '0333-5553456', 10], ['Rabia Noor', '0345-5554567', 0],
            ['Zahid Mehmood', '0301-5555678', 5], ['Samina Bibi', '0302-5556789', 0], ['Naveed Akram', '0322-5557890', 0], ['Farah Naz', '0334-5558901', 5],
            ['Haji Rafiq', '0300-5559012', 10], ['Sadia Batool', '0312-5550123', 0], ['Tariq Jamil', '0313-5551357', 0], ['Mehnaz Akhtar', '0346-5552468', 0],
            ['Ali Raza Clinic Supply', '0300-5553579', 7], ['Nusrat Parveen', '0303-5554680', 0], ['Shahid Afridi', '0315-5555791', 0],
        ] as $i => [$n, $ph, $disc]) {
            $customers[] = Customer::create(['name' => $n, 'phone' => $ph, 'code' => sprintf('C-%06d', $i + 1), 'discount_percent' => $disc, 'address' => 'Lahore', 'age' => mt_rand(18, 70), 'gender' => $i % 3 ? 'male' : 'female']);
        }

        $sales = app(SaleService::class);
        $clinicSvc = app(ClinicService::class);
        $staffShop = [$owner->id, $manager->id, $cashier->id, $cashier->id];
        $looseSizes = [10, 10, 20, 20, 30];

        // Weekly shop -> clinic transfers of dilutions and mother tinctures
        $toClinic = collect($products)->filter(fn ($p) => $p['m']->allow_loose)->values();
        for ($d = 70; $d >= 0; $d -= 7) {
            $this->transfer($shop, $clinic, now()->subDays($d)->setTime(10, 15), $toClinic->random(min(14, $toClinic->count())), $manager->id);
        }

        for ($d = 60; $d >= 0; $d--) {
            $day = now()->subDays($d)->startOfDay();
            DB::transaction(function () use ($d, $day, $products, $customers, $sales, $clinicSvc, $shop, $clinic, $staffShop, $looseSizes, $drAhmed, $drSana, $dispenser, $drAhmedUser, $drSanaUser) {
                // Shop counter
                $count = mt_rand(7, 13) + ($day->isFriday() ? -3 : 0);
                for ($s = 0; $s < $count; $s++) {
                    $at = $this->at($day, 10, 21);
                    $cust = mt_rand(1, 100) <= 45 ? $customers[array_rand($customers)] : null;
                    $items = [];
                    foreach ($this->pick($products, mt_rand(1, 3)) as $p) {
                        $m = $p['m'];
                        $avail = $this->stock->quantity($m->id, $shop->id);
                        if ($m->allow_loose && mt_rand(1, 100) <= 25) {
                            $lq = $m->loose_unit === 'tab' ? 20 : $looseSizes[array_rand($looseSizes)];
                            if ($avail * $m->pack_size < $lq) {
                                continue;
                            }
                            $items[] = ['product_id' => $m->id, 'mode' => 'loose', 'loose_qty' => $lq, 'quantity' => $lq, 'unit_price' => $m->loose_price];
                        } else {
                            $q = mt_rand(1, 100) <= 85 ? 1 : 2;
                            if ($avail < $q) {
                                continue;
                            }
                            $items[] = ['product_id' => $m->id, 'quantity' => $q, 'unit_price' => $m->price];
                        }
                    }
                    if (! $items) {
                        continue;
                    }
                    $sub = collect($items)->sum(fn ($i) => ($i['mode'] ?? 'pack') === 'loose' ? $i['loose_qty'] * $i['unit_price'] : $i['quantity'] * $i['unit_price']);
                    $discount = $cust && $cust->discount_percent > 0 ? round($sub * $cust->discount_percent / 100) : 0;
                    $credit = $cust && mt_rand(1, 100) <= 18;
                    $sales->create([
                        'branch_id' => $shop->id, 'customer_id' => $cust?->id, 'user_id' => $staffShop[array_rand($staffShop)], 'items' => $items,
                        'discount' => $discount, 'payment_method' => ['cash', 'cash', 'cash', 'mobile', 'bank'][mt_rand(0, 4)],
                        'paid_amount' => $credit ? (mt_rand(0, 1) ? 0 : round(($sub - $discount) * 0.5)) : $sub - $discount,
                        'channel' => 'pos', 'sale_date' => $at,
                    ]);
                }

                // Clinic (closed on Fridays)
                if ($d <= 45 && ! $day->isFriday()) {
                    $visits = mt_rand(6, 12);
                    for ($v = 0; $v < $visits; $v++) {
                        $at = $this->at($day, 16, 22);
                        $doctor = mt_rand(1, 100) <= 72 ? (mt_rand(0, 1) ? $drAhmed : $drSana) : null;
                        $cust = mt_rand(1, 100) <= 55 ? $customers[array_rand($customers)] : null;
                        $items = [];
                        foreach ($this->pick(array_values(array_filter($products, fn ($p) => $p['m']->allow_loose)), $doctor ? mt_rand(1, 3) : 1) as $p) {
                            $m = $p['m'];
                            $lq = $m->loose_unit === 'tab' ? 30 : [10, 10, 20][mt_rand(0, 2)];
                            if ($this->stock->quantity($m->id, $clinic->id) * $m->pack_size < $lq) {
                                continue;
                            }
                            $items[] = ['product_id' => $m->id, 'mode' => 'loose', 'loose_qty' => $lq, 'quantity' => $lq, 'unit_price' => $m->loose_price];
                        }
                        if (! $doctor && ! $items) {
                            continue;
                        }
                        $clinicSvc->create([
                            'branch_id' => $clinic->id, 'customer_id' => $cust?->id, 'doctor_id' => $doctor?->id,
                            'patient_name' => $cust ? null : ['Asif', 'Nazia', 'Kashif', 'Bushra', 'Waqas', 'Hina', 'Junaid', 'Saba'][mt_rand(0, 7)].' (walk-in)',
                            'patient_age' => mt_rand(4, 75), 'complaint' => $doctor ? ['Fever and body ache', 'Chronic cough', 'Joint pain', 'Skin allergy', 'Migraine', 'Acidity', 'Insomnia', 'Child teething'][mt_rand(0, 7)] : null,
                            'prescription' => $doctor && $items ? 'As dispensed. 4 drops 3 times a day. Follow up after 7 days.' : null,
                            'items' => $items, 'payment_method' => mt_rand(1, 100) <= 80 ? 'cash' : 'mobile', 'visit_date' => $at,
                            'user_id' => $doctor ? ($doctor->id === $drAhmed->id ? $drAhmedUser->id : $drSanaUser->id) : $dispenser->id,
                        ]);
                    }
                }
            });
        }

        // Restock purchases (some unpaid for supplier balances) and a market purchase
        foreach ([40, 25, 12, 4] as $i => $d) {
            $sup = ['bm', 'german', 'masood', 'bm'][$i];
            $lines = collect($products)->where('sup', $sup)->values()->take(8)->map(fn ($p, $k) => [$p['m'], $p['demand'] * 4 + 4, strtoupper(substr($sup, 0, 2)).now()->subDays($d)->format('ym').'-R'.$k, now()->subDays($d)->subMonths(2)->toDateString(), now()->addMonths(mt_rand(20, 40))->toDateString()])->all();
            $this->purchase($shop, $suppliers[$sup], now()->subDays($d)->setTime(12, 0), $lines, [1.0, 0.5, 0.0, 0.3][$i]);
        }
        $market = collect($products)->where('sup', 'local')->first()['m'];
        $this->purchase($shop, $suppliers['local'], now()->subDays(6)->setTime(13, 0), [[$market, 3, 'MARKET', null, now()->addYears(2)->toDateString()]], 1.0, true);

        // Expenses, doctor payouts and owner drawings
        $acc = app(AccountService::class);
        for ($m = 2; $m >= 0; $m--) {
            $base = now()->subMonths($m)->startOfMonth();
            foreach ([['Electricity', 18000, $shop], ['Electricity', 9000, $clinic], ['Tea & Refreshments', 4500, $shop], ['Transport', 6000, $shop], ['Internet & Phone', 3500, $clinic]] as [$cat, $amt, $br]) {
                $date = $base->copy()->addDays(mt_rand(2, 25));
                if ($date->isFuture()) {
                    continue;
                }
                $e = Expense::create(['branch_id' => $br->id, 'account_id' => $accounts['cash'], 'user_id' => $manager->id, 'category' => $cat, 'expense_date' => $date->toDateString(), 'amount' => $amt + mt_rand(-1500, 1500), 'description' => $cat.' bill']);
                $acc->pay(null, $e->amount, 'expense', 'EXP-'.$e->id, $e, $br->id, $cat, $date, $accounts['cash'], $manager->id);
            }
        }
        foreach ([35, 28, 21, 14, 7] as $d) {
            foreach ([$drAhmed, $drSana] as $doc) {
                $earned = (float) \App\Models\ClinicVisit::where('doctor_id', $doc->id)->where('visit_date', '<', now()->subDays($d))->sum('doctor_share')
                    - (float) DoctorPayout::where('doctor_id', $doc->id)->sum('amount');
                if ($earned > 1000) {
                    $p = DoctorPayout::create(['doctor_id' => $doc->id, 'account_id' => $accounts['cash'], 'user_id' => $owner->id, 'payout_date' => now()->subDays($d)->toDateString(), 'amount' => round($earned, -2), 'note' => 'Weekly settlement']);
                    $acc->pay(null, $p->amount, 'doctor_payout', 'DP-'.$p->id, $p, null, "Paid to {$doc->name}", now()->subDays($d)->setTime(22, 0), $accounts['cash'], $owner->id);
                }
            }
        }
        $ownerPartner = Partner::where('role', 'owner')->first();
        foreach ([[30, 50000], [3, 40000]] as [$d, $amt]) {
            $dr = Drawing::create(['partner_id' => $ownerPartner->id, 'account_id' => $accounts['bank'], 'user_id' => $owner->id, 'drawing_date' => now()->subDays($d)->toDateString(), 'amount' => $amt, 'note' => 'Owner household']);
            $acc->pay(null, $amt, 'drawing', 'DRW-'.$dr->id, $dr, null, 'Drawing: H/Dr. Taha Hussain', now()->subDays($d), $accounts['bank'], $owner->id);
        }
        // Move surplus cash to the bank every two weeks
        foreach ([45, 30, 15] as $d) {
            $acc->pay(null, 150000, 'transfer_out', 'DEP-'.$d, null, null, 'Deposited to bank', now()->subDays($d)->setTime(21, 30), $accounts['cash'], $owner->id);
            $acc->receive(null, 150000, 'transfer_in', 'DEP-'.$d, null, null, 'Cash deposit', now()->subDays($d)->setTime(21, 30), $accounts['bank'], $owner->id);
        }

        AuditObserver::$muted = false;
        $tenancy->set(null);
        date_default_timezone_set($prevTz);
    }

    protected function at(Carbon $day, int $from, int $to): Carbon
    {
        $at = $day->copy()->setTime(mt_rand($from, $to - 1), mt_rand(0, 59));

        return $at->isFuture() ? now()->subMinutes(mt_rand(3, 90)) : $at;
    }

    protected function pick(array $products, int $n): array
    {
        $pool = [];
        foreach ($products as $p) {
            for ($k = 0; $k < $p['demand']; $k++) {
                $pool[] = $p;
            }
        }
        $out = [];
        for ($i = 0; $i < $n && $pool; $i++) {
            $p = $pool[array_rand($pool)];
            $out[$p['m']->id] = $p;
        }

        return array_values($out);
    }

    /** @param array<int, array{0: Product, 1: float, 2: string, 3: ?string, 4: ?string}> $lines */
    protected function purchase($branch, Supplier $supplier, Carbon $at, array $lines, float $paidRatio, bool $market = false): Purchase
    {
        $subtotal = 0;
        foreach ($lines as [$p, $qty]) {
            $subtotal += $qty * $p->cost_price;
        }
        $grand = round($subtotal, 2);
        $paid = round($grand * $paidRatio, -1);
        $paid = min($paid, $grand);
        $purchase = Purchase::create([
            'branch_id' => $branch->id, 'supplier_id' => $supplier->id, 'user_id' => null,
            'reference' => DocumentNumber::next(Purchase::class, 'reference', $market ? 'MKT' : 'PO'),
            'purchase_date' => $at->toDateString(), 'status' => 'received', 'is_market' => $market,
            'subtotal' => $grand, 'grand_total' => $grand, 'paid_amount' => $paid,
            'payment_status' => $paid >= $grand ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'), 'received_at' => $at, 'created_at' => $at, 'updated_at' => $at,
        ]);
        foreach ($lines as [$p, $qty, $batch, $mfg, $exp]) {
            $purchase->items()->create(['product_id' => $p->id, 'batch_no' => $batch, 'mfg_date' => $mfg, 'exp_date' => $exp, 'quantity' => $qty, 'unit_cost' => $p->cost_price, 'subtotal' => round($qty * $p->cost_price, 2)]);
            $this->stock->move($p->id, $branch->id, $qty, $at->lt(now()->subDays(70)) ? 'opening' : 'purchase', $purchase->reference, $purchase,
                at: $at, batches: [['batch_no' => $batch, 'mfg_date' => $mfg, 'exp_date' => $exp, 'qty' => $qty, 'cost' => $p->cost_price, 'purchase_id' => $purchase->id]]);
        }
        if ($paid > 0) {
            Payment::create(['payable_type' => Purchase::class, 'payable_id' => $purchase->id, 'amount' => $paid, 'method' => $market ? 'cash' : 'bank', 'paid_on' => $at->toDateString()]);
            app(AccountService::class)->pay($market ? 'cash' : 'bank', $paid, 'purchase_payment', $purchase->reference, $purchase, $branch->id, 'Paid to '.$supplier->company, $at);
        }

        return $purchase;
    }

    protected function transfer($from, $to, Carbon $at, $list, int $userId): void
    {
        $t = Transfer::create(['from_branch_id' => $from->id, 'to_branch_id' => $to->id, 'user_id' => $userId, 'reference' => DocumentNumber::next(Transfer::class, 'reference', 'TRF'),
            'transfer_date' => $at->toDateString(), 'status' => 'completed', 'notes' => 'Weekly stock for clinic dispensary', 'created_at' => $at]);
        foreach ($list as $p) {
            $m = $p['m'];
            $need = 3 - $this->stock->quantity($m->id, $to->id);
            $qty = min(max(0, (int) ceil($need)), (int) floor($this->stock->quantity($m->id, $from->id)) - 2);
            if ($qty < 1) {
                continue;
            }
            $t->items()->create(['product_id' => $m->id, 'quantity' => $qty]);
            $out = $this->stock->move($m->id, $from->id, -$qty, 'transfer_out', $t->reference, $t, userId: $userId, at: $at);
            $this->stock->move($m->id, $to->id, $qty, 'transfer_in', $t->reference, $t, userId: $userId, at: $at, batches: $out->batches ?? []);
        }
    }
}

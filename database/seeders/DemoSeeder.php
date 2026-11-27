<?php

namespace Database\Seeders;

use App\Models\Adjustment;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\Transfer;
use App\Models\Unit;
use App\Models\User;
use App\Services\DocumentNumber;
use App\Services\SaleService;
use App\Services\StockService;
use App\Services\TenantProvisioner;
use App\Support\Tenancy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * "Brooklyn Mart": a 3-branch US convenience retailer with ~60 days of history.
 */
class DemoSeeder extends Seeder
{
    protected StockService $stock;

    protected SaleService $sales;

    protected array $users = [];

    public function run(): void
    {
        mt_srand(2026);
        $this->stock = app(StockService::class);
        $this->sales = app(SaleService::class);

        foreach (Tenant::whereIn('slug', ['demo', 'brooklyn-mart'])->get() as $old) {
            $old->delete();
        }
        User::whereIn('email', ['admin@demo.com', 'manager@demo.com', 'staff@demo.com', 'emily@demo.com', 'james@demo.com'])->delete();

        $result = app(TenantProvisioner::class)->provision(
            ['name' => 'Brooklyn Mart', 'slug' => 'brooklyn-mart', 'phone' => '(718) 555-0142', 'address' => '245 Atlantic Ave, Brooklyn, NY 11201', 'email' => 'hello@brooklynmart.demo', 'branch_name' => 'Brooklyn Flagship'],
            ['name' => 'Michael Carter', 'email' => 'admin@demo.com', 'password' => 'password', 'phone' => '(718) 555-0100'],
            Plan::where('slug', 'business')->first(),
            'active',
        );

        /** @var Tenant $tenant */
        $tenant = $result['tenant'];
        app(Tenancy::class)->set($tenant);
        $roles = $result['roles'];
        $main = $result['branch'];
        $main->update(['code' => 'BKN', 'email' => 'brooklyn@brooklynmart.demo']);

        $manhattan = Branch::create(['name' => 'Manhattan 5th Ave', 'code' => 'MAN', 'phone' => '(212) 555-0187', 'address' => '512 5th Ave, New York, NY 10036', 'email' => 'manhattan@brooklynmart.demo']);
        $queens = Branch::create(['name' => 'Queens Outlet', 'code' => 'QNS', 'phone' => '(718) 555-0163', 'address' => '37-02 Main St, Flushing, NY 11354', 'email' => 'queens@brooklynmart.demo']);
        $branches = [$main, $manhattan, $queens];

        $admin = $result['admin'];
        $this->users = [
            $main->id => [$admin->id],
            $manhattan->id => [],
            $queens->id => [],
        ];
        $people = [
            ['Sarah Johnson', 'manager@demo.com', 'manager', $main],
            ['David Miller', 'staff@demo.com', 'staff', $main],
            ['Emily Davis', 'emily@demo.com', 'staff', $manhattan],
            ['James Wilson', 'james@demo.com', 'manager', $queens],
        ];
        foreach ($people as [$name, $email, $role, $branch]) {
            $u = User::create(['tenant_id' => $tenant->id, 'role_id' => $roles[$role]->id, 'branch_id' => $branch->id, 'name' => $name, 'email' => $email, 'password' => 'password', 'phone' => '(718) 555-01'.mt_rand(10, 99)]);
            $this->users[$branch->id][] = $u->id;
        }
        $this->users[$manhattan->id][] = $admin->id;

        // Catalog
        $cats = [];
        foreach (['Beverages', 'Snacks', 'Dairy & Eggs', 'Bakery', 'Frozen Foods', 'Household', 'Personal Care', 'Electronics Accessories', 'Pantry'] as $c) {
            $cats[$c] = Category::create(['name' => $c])->id;
        }
        Category::where('name', 'General')->delete();
        $brands = [];
        foreach (['Coca-Cola', 'PepsiCo', 'Nestle', "Kellogg's", 'Frito-Lay', 'Kraft Heinz', 'Procter & Gamble', 'Colgate', 'Anker', 'Store Brand', 'Horizon Organic', 'Ben & Jerry\'s'] as $b) {
            $brands[$b] = Brand::create(['name' => $b])->id;
        }
        $units = Unit::pluck('id', 'short_name');

        // name, category, brand, unit, cost, price, taxable, alert, demand(1-5)
        $catalog = [
            ['Coca-Cola Classic 12oz Can', 'Beverages', 'Coca-Cola', 'pc', 0.45, 1.29, true, 48, 5],
            ['Coca-Cola Zero Sugar 20oz', 'Beverages', 'Coca-Cola', 'pc', 0.95, 2.29, true, 24, 4],
            ['Diet Coke 2L Bottle', 'Beverages', 'Coca-Cola', 'pc', 1.35, 2.99, true, 12, 3],
            ['Pepsi 12-Pack Cans', 'Beverages', 'PepsiCo', 'pk', 4.80, 8.49, true, 10, 3],
            ['Gatorade Cool Blue 28oz', 'Beverages', 'PepsiCo', 'pc', 1.10, 2.49, true, 24, 4],
            ['Poland Spring Water 16.9oz 24pk', 'Beverages', 'Nestle', 'pk', 3.90, 6.99, false, 10, 4],
            ['Starbucks Cold Brew 11oz', 'Beverages', 'Store Brand', 'pc', 2.10, 4.29, true, 12, 2],
            ['Red Bull Energy 8.4oz', 'Beverages', 'Store Brand', 'pc', 1.55, 3.49, true, 24, 4],
            ['Tropicana Orange Juice 52oz', 'Beverages', 'PepsiCo', 'pc', 2.60, 4.99, false, 8, 2],
            ["Lay's Classic Chips 8oz", 'Snacks', 'Frito-Lay', 'pc', 2.05, 4.49, true, 15, 4],
            ['Doritos Nacho Cheese 9.25oz', 'Snacks', 'Frito-Lay', 'pc', 2.30, 4.99, true, 15, 4],
            ['Cheetos Crunchy 8.5oz', 'Snacks', 'Frito-Lay', 'pc', 2.10, 4.49, true, 12, 3],
            ["Pringles Original 5.2oz", 'Snacks', "Kellogg's", 'pc', 1.40, 2.79, true, 12, 3],
            ['KitKat Bar 1.5oz', 'Snacks', 'Nestle', 'pc', 0.55, 1.49, true, 36, 5],
            ["Reese's Peanut Butter Cups", 'Snacks', 'Store Brand', 'pc', 0.60, 1.59, true, 36, 5],
            ['Planters Salted Peanuts 16oz', 'Snacks', 'Kraft Heinz', 'pc', 2.90, 5.49, true, 8, 2],
            ['Nature Valley Granola Bars 6ct', 'Snacks', 'Store Brand', 'box', 2.20, 4.29, false, 10, 3],
            ['Horizon Organic Whole Milk 1/2 gal', 'Dairy & Eggs', 'Horizon Organic', 'pc', 3.10, 5.49, false, 12, 4],
            ['Large Grade A Eggs 12ct', 'Dairy & Eggs', 'Store Brand', 'dz', 2.40, 4.29, false, 12, 4],
            ['Kraft Singles American Cheese', 'Dairy & Eggs', 'Kraft Heinz', 'pk', 2.70, 4.99, false, 8, 3],
            ['Chobani Greek Yogurt 5.3oz', 'Dairy & Eggs', 'Store Brand', 'pc', 0.85, 1.79, false, 18, 3],
            ['Philadelphia Cream Cheese 8oz', 'Dairy & Eggs', 'Kraft Heinz', 'pc', 1.90, 3.49, false, 8, 2],
            ['Butter Unsalted 1lb', 'Dairy & Eggs', 'Store Brand', 'pc', 3.20, 5.79, false, 8, 2],
            ['Wonder Classic White Bread', 'Bakery', 'Store Brand', 'pc', 1.70, 3.29, false, 10, 3],
            ['Thomas English Muffins 6ct', 'Bakery', 'Store Brand', 'pk', 2.30, 4.49, false, 8, 2],
            ['NY Plain Bagels 6ct', 'Bakery', 'Store Brand', 'pk', 2.60, 5.49, false, 10, 3],
            ['Chocolate Chip Cookies 13oz', 'Bakery', 'Store Brand', 'pk', 2.10, 4.29, true, 8, 2],
            ["Ben & Jerry's Half Baked Pint", 'Frozen Foods', "Ben & Jerry's", 'pc', 3.40, 6.49, true, 8, 3],
            ['DiGiorno Pepperoni Pizza', 'Frozen Foods', 'Nestle', 'pc', 4.60, 8.99, false, 6, 2],
            ['Hot Pockets Pepperoni 2ct', 'Frozen Foods', 'Nestle', 'pk', 2.20, 4.29, false, 10, 3],
            ["Eggo Homestyle Waffles 10ct", 'Frozen Foods', "Kellogg's", 'box', 2.30, 4.49, false, 8, 2],
            ['Tide Pods Laundry 42ct', 'Household', 'Procter & Gamble', 'box', 10.50, 16.99, true, 6, 2],
            ['Bounty Paper Towels 6 Rolls', 'Household', 'Procter & Gamble', 'pk', 9.20, 14.99, true, 6, 2],
            ['Charmin Ultra Soft 12 Rolls', 'Household', 'Procter & Gamble', 'pk', 10.80, 17.49, true, 6, 2],
            ['Dawn Dish Soap 19.4oz', 'Household', 'Procter & Gamble', 'pc', 2.40, 4.29, true, 8, 2],
            ['Glad Trash Bags 13gal 40ct', 'Household', 'Store Brand', 'box', 5.90, 9.99, true, 6, 2],
            ['Clorox Disinfecting Wipes 75ct', 'Household', 'Store Brand', 'pk', 3.80, 6.79, true, 8, 2],
            ['Crest Pro-Health Toothpaste', 'Personal Care', 'Procter & Gamble', 'pc', 2.70, 4.99, true, 8, 2],
            ['Colgate Total Toothbrush 2pk', 'Personal Care', 'Colgate', 'pk', 3.10, 5.99, true, 6, 1],
            ['Head & Shoulders Shampoo 13.5oz', 'Personal Care', 'Procter & Gamble', 'pc', 4.60, 7.99, true, 6, 1],
            ['Gillette Fusion Razor Blades 4ct', 'Personal Care', 'Procter & Gamble', 'pk', 11.50, 18.99, true, 4, 1],
            ['Dove Beauty Bar 4pk', 'Personal Care', 'Store Brand', 'pk', 3.90, 6.99, true, 6, 1],
            ['Advil Ibuprofen 50ct', 'Personal Care', 'Store Brand', 'box', 4.80, 8.49, true, 6, 2],
            ['Anker USB-C Cable 6ft', 'Electronics Accessories', 'Anker', 'pc', 6.50, 14.99, true, 5, 1],
            ['Anker 20W USB-C Wall Charger', 'Electronics Accessories', 'Anker', 'pc', 9.80, 19.99, true, 4, 1],
            ['Lightning Cable 3ft', 'Electronics Accessories', 'Store Brand', 'pc', 3.20, 9.99, true, 5, 1],
            ['Duracell AA Batteries 8pk', 'Electronics Accessories', 'Store Brand', 'pk', 5.40, 9.99, true, 6, 2],
            ['Earbuds with Mic', 'Electronics Accessories', 'Store Brand', 'pc', 4.10, 12.99, true, 4, 1],
            ['Heinz Tomato Ketchup 32oz', 'Pantry', 'Kraft Heinz', 'pc', 2.60, 4.79, false, 8, 2],
            ['Kraft Mac & Cheese 7.25oz', 'Pantry', 'Kraft Heinz', 'box', 0.70, 1.49, false, 24, 4],
            ["Kellogg's Frosted Flakes 13.5oz", 'Pantry', "Kellogg's", 'box', 2.80, 5.29, false, 8, 3],
            ['Barilla Spaghetti 1lb', 'Pantry', 'Store Brand', 'pc', 1.05, 2.19, false, 12, 3],
            ['Ragu Traditional Sauce 24oz', 'Pantry', 'Store Brand', 'pc', 1.90, 3.79, false, 10, 2],
            ['Jif Creamy Peanut Butter 16oz', 'Pantry', 'Store Brand', 'pc', 2.30, 4.29, false, 8, 2],
            ['Nescafe Clasico Instant Coffee 7oz', 'Pantry', 'Nestle', 'pc', 5.20, 8.99, false, 6, 1],
            ['Domino Granulated Sugar 4lb', 'Pantry', 'Store Brand', 'pc', 2.40, 4.29, false, 6, 1],
            ['Cup Noodles Chicken 2.25oz', 'Pantry', 'Nestle', 'pc', 0.35, 0.99, false, 36, 5],
        ];

        $products = [];
        foreach ($catalog as $i => [$name, $cat, $brand, $unit, $cost, $price, $taxable, $alert, $demand]) {
            $sku = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $cat), 0, 3)).'-'.str_pad((string) ($i + 101), 4, '0', STR_PAD_LEFT);
            $products[] = [
                'model' => Product::create([
                    'name' => $name, 'sku' => $sku, 'barcode' => $this->ean13('0'.str_pad((string) (49000000000 + $i * 7919), 11, '0', STR_PAD_LEFT)),
                    'barcode_type' => 'EAN13', 'category_id' => $cats[$cat], 'brand_id' => $brands[$brand], 'unit_id' => $units[$unit] ?? null,
                    'cost_price' => $cost, 'price' => $price, 'tax_rate' => $taxable ? 8.875 : 0, 'alert_quantity' => $alert,
                    'description' => "{$name}. Popular {$cat} item.", 'is_active' => true,
                ]),
                'demand' => $demand,
            ];
        }

        // Parties
        $suppliers = [];
        foreach ([
            ['Atlantic Food Distributors', 'Robert Hayes', 'orders@atlanticfood.demo', '(201) 555-0110', 'Secaucus, NJ'],
            ['Empire Wholesale Supply', 'Linda Brooks', 'sales@empirewholesale.demo', '(718) 555-0122', 'Long Island City, NY'],
            ['Hudson Valley Dairy Co.', 'Mark Peterson', 'dispatch@hudsondairy.demo', '(845) 555-0133', 'Poughkeepsie, NY'],
            ['Metro Beverage Group', 'Angela Torres', 'accounts@metrobev.demo', '(212) 555-0144', 'Bronx, NY'],
            ['Liberty Household Goods', 'Kevin Reed', 'info@libertyhousehold.demo', '(973) 555-0155', 'Newark, NJ'],
            ['TechNest Accessories', 'Priya Shah', 'b2b@technest.demo', '(646) 555-0166', 'New York, NY'],
        ] as [$company, $contact, $email, $phone, $city]) {
            $suppliers[] = Supplier::create(['name' => $contact, 'company' => $company, 'email' => $email, 'phone' => $phone, 'address' => $city, 'tax_number' => 'EIN 8'.mt_rand(1000000, 9999999)]);
        }
        $supplierFor = fn (string $cat) => match ($cat) {
            'Beverages' => $suppliers[3], 'Dairy & Eggs', 'Bakery', 'Frozen Foods' => $suppliers[2],
            'Household', 'Personal Care' => $suppliers[4], 'Electronics Accessories' => $suppliers[5],
            'Snacks' => $suppliers[1], default => $suppliers[0],
        };

        $customers = [];
        foreach ([
            ['Jennifer Martinez', null], ['Christopher Lee', null], ['Ashley Thompson', null], ['Matthew Garcia', null], ['Jessica Robinson', null],
            ['Daniel Clark', null], ['Amanda Lewis', null], ['Joshua Walker', null], ['Brittany Hall', null], ['Andrew Young', null],
            ['Megan King', null], ['Ryan Wright', null], ['Nicole Scott', null], ['Brandon Green', null], ['Samantha Adams', null],
            ['Tom Bennett', 'Bennett Deli & Catering'], ['Rachel Kim', 'Park Slope Daycare'], ['Carlos Rivera', 'Rivera Construction LLC'],
            ['Olivia Turner', 'Turner Event Planning'], ['Greg Foster', 'Foster Fitness Studio'],
        ] as [$name, $company]) {
            $slug = strtolower(str_replace(' ', '.', $name));
            $customers[] = Customer::create(['name' => $name, 'company' => $company, 'email' => "{$slug}@example.com", 'phone' => '(347) 555-'.mt_rand(1000, 9999), 'address' => ['Brooklyn, NY', 'Manhattan, NY', 'Queens, NY'][mt_rand(0, 2)]]);
        }
        $businessCustomers = array_slice($customers, 15);

        // History starts ~62 days ago with an opening stock purchase per branch.
        $start = now()->subDays(62)->startOfDay();
        foreach ($branches as $bi => $branch) {
            $bySupplier = [];
            foreach ($products as $i => $p) {
                $cat = array_search($p['model']->category_id, $cats, true);
                $bySupplier[$supplierFor($cat)->id][] = $p;
            }
            foreach ($bySupplier as $supplierId => $list) {
                $lines = [];
                foreach ($list as $p) {
                    $base = (int) ($p['demand'] * ($bi === 0 ? 12 : 8) + $p['model']->alert_quantity + mt_rand(5, 15));
                    $lines[] = [$p['model'], $base];
                }
                $this->purchase($branch, $supplierId, $start->copy()->addHours(9 + $bi), $lines, 'received', 1.0);
            }
        }

        // Daily trading
        $days = 60;
        for ($d = $days; $d >= 0; $d--) {
            $day = now()->subDays($d)->startOfDay();
            DB::transaction(function () use ($day, $d, $branches, $products, $customers, $businessCustomers, $suppliers, $supplierFor, $cats) {
                foreach ($branches as $bi => $branch) {
                    $weekend = $day->isWeekend();
                    $count = match ($bi) { 0 => mt_rand(6, 10), 1 => mt_rand(4, 7), default => mt_rand(3, 5) } + ($weekend ? 2 : 0);
                    if ($d === 0) {
                        $count = (int) ceil($count * min(1, max(0.2, now()->hour / 20)));
                    }
                    for ($s = 0; $s < $count; $s++) {
                        $at = $day->copy()->addHours(mt_rand(8, 20))->addMinutes(mt_rand(0, 59));
                        if ($at->isFuture()) {
                            $at = now()->subMinutes(mt_rand(1, 120));
                        }
                        $invoice = mt_rand(1, 100) <= 6;
                        $this->sale($branch, $at, $products, $invoice ? $businessCustomers[array_rand($businessCustomers)] : (mt_rand(1, 100) <= 25 ? $customers[mt_rand(0, 14)] : null), $invoice);
                    }

                    // Restock every ~10 days per branch (some left as open orders near the end)
                    if ($d % 10 === ($bi * 3) % 10 && $d > 0) {
                        $this->restock($branch, $day->copy()->addHours(8), $products, $supplierFor, $cats, $d < 4 ? 'ordered' : 'received');
                    }
                }
            });
        }

        // Transfers, adjustments and returns for a realistic ledger
        $this->transfer($main, $manhattan, now()->subDays(20), $products, 4);
        $this->transfer($main, $queens, now()->subDays(12), $products, 3);
        $this->transfer($manhattan, $queens, now()->subDays(5), $products, 2);
        $this->adjust($main, now()->subDays(15), 'damaged', $products, 2);
        $this->adjust($manhattan, now()->subDays(8), 'expired', $products, 2);
        $this->adjust($queens, now()->subDays(3), 'count_correction', $products, 3);

        foreach (Sale::where('channel', 'pos')->inRandomOrder()->limit(6)->get() as $sale) {
            $this->returnSale($sale);
        }

        // A few items deliberately low so alerts show up in the demo
        foreach (array_slice($products, 0, 60, true) as $i => $p) {
            if (in_array($i, [6, 15, 21, 40, 44], true)) {
                $qty = $this->stock->quantity($p['model']->id, $main->id);
                $target = max(0, $p['model']->alert_quantity - mt_rand(1, 4));
                if ($qty > $target) {
                    $adj = Adjustment::create(['branch_id' => $main->id, 'user_id' => $admin->id, 'reference' => DocumentNumber::next(Adjustment::class, 'reference', 'ADJ'), 'adjustment_date' => now()->subDays(1)->toDateString(), 'reason' => 'count_correction', 'notes' => 'Cycle count']);
                    $adj->items()->create(['product_id' => $p['model']->id, 'type' => 'subtract', 'quantity' => $qty - $target]);
                    $this->stock->move($p['model']->id, $main->id, -($qty - $target), 'adjustment', $adj->reference, $adj, 'Stock count correction', userId: $admin->id, at: now()->subDays(1));
                }
            }
        }
    }

    protected function userFor(Branch $branch): int
    {
        $ids = $this->users[$branch->id] ?: [array_values($this->users)[0][0]];

        return $ids[array_rand($ids)];
    }

    protected function sale(Branch $branch, Carbon $at, array $products, ?Customer $customer, bool $invoice): void
    {
        $lines = [];
        $n = $invoice ? mt_rand(3, 7) : (mt_rand(1, 100) <= 55 ? mt_rand(1, 2) : mt_rand(3, 5));
        $pool = [];
        foreach ($products as $p) {
            for ($k = 0; $k < $p['demand']; $k++) {
                $pool[] = $p['model'];
            }
        }
        $picked = [];
        for ($i = 0; $i < $n; $i++) {
            $product = $pool[array_rand($pool)];
            if (isset($picked[$product->id])) {
                continue;
            }
            $qty = $invoice ? mt_rand(4, 18) : (mt_rand(1, 100) <= 75 ? 1 : mt_rand(2, 4));
            $available = $this->stock->quantity($product->id, $branch->id);
            if ($available < $qty) {
                continue;
            }
            $picked[$product->id] = true;
            $lines[] = ['product_id' => $product->id, 'quantity' => $qty, 'unit_price' => $product->price];
        }
        if (! $lines) {
            return;
        }

        $methods = ['cash', 'card', 'card', 'card', 'mobile'];
        $paidFull = ! $invoice || mt_rand(1, 100) <= 45;
        $payload = [
            'branch_id' => $branch->id,
            'customer_id' => $customer?->id,
            'user_id' => $this->userFor($branch),
            'items' => $lines,
            'discount' => mt_rand(1, 100) <= 8 ? mt_rand(1, 3) : 0,
            'payment_method' => $invoice ? 'bank' : $methods[array_rand($methods)],
            'channel' => $invoice ? 'invoice' : 'pos',
            'sale_date' => $at,
            'due_date' => $invoice ? $at->copy()->addDays(30)->toDateString() : null,
        ];
        if (! $paidFull) {
            $payload['paid_amount'] = mt_rand(0, 1) ? 0 : 50;
        } elseif ($payload['payment_method'] === 'cash') {
            $payload['paid_amount'] = null; // exact, set below
        }

        $sale = $this->sales->create(array_filter($payload, fn ($v) => $v !== null));
        if ($payload['payment_method'] === 'cash' && $paidFull && ! $invoice) {
            $tendered = ceil($sale->grand_total / 5) * 5;
            $sale->update(['change_amount' => round($tendered - $sale->grand_total, 2)]);
        }
        $sale->forceFill(['created_at' => $at, 'updated_at' => $at])->saveQuietly();
    }

    protected function purchase(Branch $branch, int $supplierId, Carbon $at, array $lines, string $status, float $paidRatio): Purchase
    {
        $subtotal = 0;
        foreach ($lines as [$product, $qty]) {
            $subtotal += round($qty * $product->cost_price, 2);
        }
        $shipping = $subtotal > 500 ? 0 : 25;
        $grand = round($subtotal + $shipping, 2);
        $paid = round($grand * $paidRatio, 2);
        $userId = $this->userFor($branch);

        $purchase = Purchase::create([
            'branch_id' => $branch->id, 'supplier_id' => $supplierId, 'user_id' => $userId,
            'reference' => DocumentNumber::next(Purchase::class, 'reference', 'PO'),
            'purchase_date' => $at->toDateString(), 'status' => $status,
            'subtotal' => $subtotal, 'tax_total' => 0, 'discount' => 0, 'shipping' => $shipping, 'grand_total' => $grand,
            'paid_amount' => $paid, 'payment_status' => $paid >= $grand ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'),
            'received_at' => $status === 'received' ? $at : null,
            'created_at' => $at, 'updated_at' => $at,
        ]);
        foreach ($lines as [$product, $qty]) {
            $purchase->items()->create(['product_id' => $product->id, 'quantity' => $qty, 'unit_cost' => $product->cost_price, 'tax_rate' => 0, 'tax_amount' => 0, 'subtotal' => round($qty * $product->cost_price, 2)]);
            if ($status === 'received') {
                $this->stock->move($product->id, $branch->id, $qty, $at->lt(now()->subDays(61)) ? 'opening' : 'purchase', $purchase->reference, $purchase, userId: $userId, at: $at);
            }
        }
        if ($paid > 0) {
            Payment::create(['payable_type' => Purchase::class, 'payable_id' => $purchase->id, 'user_id' => $userId, 'amount' => $paid, 'method' => 'bank', 'paid_on' => $at->toDateString()]);
        }

        return $purchase;
    }

    protected function restock(Branch $branch, Carbon $at, array $products, callable $supplierFor, array $cats, string $status): void
    {
        $bySupplier = [];
        foreach ($products as $p) {
            $qty = $this->stock->quantity($p['model']->id, $branch->id);
            $target = $p['demand'] * ($branch->code === 'BKN' ? 12 : 8) + $p['model']->alert_quantity + 10;
            if ($qty < $target * 0.6) {
                $cat = array_search($p['model']->category_id, $cats, true);
                $bySupplier[$supplierFor($cat)->id][] = [$p['model'], (int) round($target - $qty)];
            }
        }
        foreach ($bySupplier as $supplierId => $lines) {
            $ratio = $status === 'ordered' ? 0 : [1.0, 1.0, 0.5, 0][mt_rand(0, 3)];
            $this->purchase($branch, $supplierId, $at, $lines, $status, $ratio);
        }
    }

    protected function transfer(Branch $from, Branch $to, Carbon $at, array $products, int $lines): void
    {
        $userId = $this->userFor($from);
        $t = Transfer::create(['from_branch_id' => $from->id, 'to_branch_id' => $to->id, 'user_id' => $userId, 'reference' => DocumentNumber::next(Transfer::class, 'reference', 'TRF'), 'transfer_date' => $at->toDateString(), 'status' => 'completed', 'notes' => 'Rebalancing stock between stores', 'created_at' => $at]);
        foreach (array_rand($products, $lines) as $i) {
            $p = $products[$i]['model'];
            $qty = min(12, (int) floor($this->stock->quantity($p->id, $from->id) / 3));
            if ($qty < 1) {
                continue;
            }
            $t->items()->create(['product_id' => $p->id, 'quantity' => $qty]);
            $this->stock->move($p->id, $from->id, -$qty, 'transfer_out', $t->reference, $t, userId: $userId, at: $at);
            $this->stock->move($p->id, $to->id, $qty, 'transfer_in', $t->reference, $t, userId: $userId, at: $at);
        }
    }

    protected function adjust(Branch $branch, Carbon $at, string $reason, array $products, int $lines): void
    {
        $userId = $this->userFor($branch);
        $a = Adjustment::create(['branch_id' => $branch->id, 'user_id' => $userId, 'reference' => DocumentNumber::next(Adjustment::class, 'reference', 'ADJ'), 'adjustment_date' => $at->toDateString(), 'reason' => $reason, 'notes' => ucfirst(str_replace('_', ' ', $reason)).' items removed from shelf', 'created_at' => $at]);
        foreach (array_rand($products, $lines) as $i) {
            $p = $products[$i]['model'];
            $qty = min(3, (int) $this->stock->quantity($p->id, $branch->id));
            if ($qty < 1) {
                continue;
            }
            $type = $reason === 'count_correction' && mt_rand(0, 1) ? 'add' : 'subtract';
            $a->items()->create(['product_id' => $p->id, 'type' => $type, 'quantity' => $qty]);
            $this->stock->move($p->id, $branch->id, $type === 'add' ? $qty : -$qty, 'adjustment', $a->reference, $a, ucfirst(str_replace('_', ' ', $reason)), userId: $userId, at: $at);
        }
    }

    protected function returnSale(Sale $sale): void
    {
        $item = SaleItem::where('sale_id', $sale->id)->first();
        if (! $item) {
            return;
        }
        $at = $sale->sale_date->copy()->addDays(mt_rand(1, 3));
        if ($at->isFuture()) {
            $at = now();
        }
        $unit = round($item->unit_price * (1 + $item->tax_rate / 100), 2);
        $ret = SaleReturn::create(['sale_id' => $sale->id, 'branch_id' => $sale->branch_id, 'user_id' => $sale->user_id, 'reference' => DocumentNumber::next(SaleReturn::class, 'reference', 'RET'), 'return_date' => $at->toDateString(), 'total' => $unit, 'refund_method' => $sale->payment_method === 'cash' ? 'cash' : 'card', 'reason' => ['Damaged packaging', 'Changed mind', 'Wrong item'][mt_rand(0, 2)]]);
        $ret->items()->create(['sale_item_id' => $item->id, 'product_id' => $item->product_id, 'quantity' => 1, 'unit_price' => $unit, 'subtotal' => $unit]);
        $item->increment('returned_quantity', 1);
        $remaining = SaleItem::where('sale_id', $sale->id)->selectRaw('SUM(quantity - returned_quantity) as r')->value('r');
        $sale->update(['status' => $remaining > 0 ? 'partially_returned' : 'returned']);
        $this->stock->move($item->product_id, $sale->branch_id, 1, 'sale_return', $ret->reference, $ret, userId: $sale->user_id, at: $at);
    }

    protected function ean13(string $twelve): string
    {
        $twelve = substr($twelve, 0, 12);
        $sum = 0;
        for ($i = 0; $i < 12; $i++) {
            $sum += (int) $twelve[$i] * ($i % 2 ? 3 : 1);
        }

        return $twelve.((10 - $sum % 10) % 10);
    }
}

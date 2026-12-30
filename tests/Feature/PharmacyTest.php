<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\ClinicVisit;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\Stock;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Pharmacy\ClinicService;
use App\Support\Tenancy;
use Database\Seeders\PharmacyDemoSeeder;
use Database\Seeders\PlatformSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PharmacyTest extends TestCase
{
    use RefreshDatabase;

    protected User $owner;

    protected string $s = '/friends-homoeo';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PlatformSeeder::class);
        $this->seed(PharmacyDemoSeeder::class);
        $this->owner = User::where('email', 'admin@friendshomoeo.com')->firstOrFail();
    }

    protected function as(string $email = 'admin@friendshomoeo.com'): User
    {
        $u = User::where('email', $email)->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->actingAs($u);

        return $u;
    }

    protected function tenantScope(): void
    {
        app(Tenancy::class)->set($this->owner->tenant);
    }

    public function test_split_rules(): void
    {
        $settings = ['doctor_share_percent' => 60, 'counter_shop_percent' => 40];
        $doc = new Doctor(['share_percent' => null]);
        $a = ClinicService::split(1000, $doc, $settings);
        $this->assertSame('consultation', $a['type']);
        $this->assertEquals(600, $a['doctor_share']);
        $this->assertEquals(400, $a['shop_share']);
        $b = ClinicService::split(500, null, $settings);
        $this->assertSame('counter', $b['type']);
        $this->assertEquals(200, $b['shop_share']);
        $this->assertEquals(300, $b['clinic_share']);
    }

    public function test_pages_render(): void
    {
        $this->withoutExceptionHandling();
        $this->as();
        $this->tenantScope();
        $visit = ClinicVisit::first();
        $customer = Customer::first();
        $account = Account::first();
        $supplier = \App\Models\Supplier::first();
        $product = Product::first();
        app(Tenancy::class)->set(null);

        foreach (['/dashboard', '/pos', '/products', '/products/create', '/products/'.$product->id, '/stock', '/purchases', '/purchases/create', '/sales', '/transfers', '/transfers/create',
            '/customers', '/suppliers', '/users', '/roles', '/branches', '/settings',
            '/pharmacy/clinic', '/pharmacy/clinic/desk', '/pharmacy/clinic/'.$visit->id, '/pharmacy/doctors', '/pharmacy/batches', '/pharmacy/batches?view=expired',
            '/pharmacy/reorder', '/pharmacy/accounts', '/pharmacy/accounts/'.$account->id, '/pharmacy/expenses', '/pharmacy/partners', '/pharmacy/activity',
            '/pharmacy/customers/'.$customer->id.'/statement', '/pharmacy/suppliers/'.$supplier->id.'/statement'] as $path) {
            $this->get($this->s.$path)->assertOk();
        }
        foreach (array_keys(\App\Http\Controllers\Pharmacy\ReportController::TYPES) as $type) {
            $this->get($this->s.'/pharmacy/reports/'.$type)->assertOk();
        }
    }

    public function test_loose_sale_uses_fefo_batches_and_records_cash(): void
    {
        $this->as();
        $this->tenantScope();
        $shopId = $this->owner->branch_id;
        $product = Product::where('allow_loose', true)->where('loose_unit', 'ml')->whereHas('stocks', fn ($q) => $q->where('branch_id', $shopId)->where('quantity', '>', 2))->firstOrFail();
        $before = Stock::where('product_id', $product->id)->where('branch_id', $shopId)->value('quantity');
        $cash = Account::where('type', 'cash')->first();
        $cashBefore = $cash->balance();
        app(Tenancy::class)->set(null);

        $res = $this->postJson($this->s.'/pos', [
            'items' => [['product_id' => $product->id, 'mode' => 'loose', 'loose_qty' => 10, 'quantity' => 10, 'unit_price' => $product->loose_price]],
            'payment_method' => 'cash', 'paid_amount' => 10 * $product->loose_price,
        ])->assertOk();

        $this->tenantScope();
        $after = Stock::where('product_id', $product->id)->where('branch_id', $shopId)->value('quantity');
        $this->assertEqualsWithDelta($before - 10 / $product->pack_size, $after, 0.0002);
        $item = \App\Models\SaleItem::where('sale_id', $res->json('sale.id'))->first();
        $this->assertSame('loose', $item->sale_mode);
        $this->assertNotEmpty($item->batch_info);
        $this->assertEqualsWithDelta($cashBefore + 10 * $product->loose_price, $cash->fresh()->balance(), 0.01);
        $this->assertEqualsWithDelta((float) $after, (float) ProductBatch::where('product_id', $product->id)->where('branch_id', $shopId)->sum('quantity'), 0.001);
    }

    public function test_clinic_visit_split_and_fee_slip(): void
    {
        $this->as('dr.ahmed@friendshomoeo.com');
        $this->tenantScope();
        $doctor = Doctor::where('name', 'Dr. Ahmed Raza')->first();
        $clinicId = \App\Models\Branch::where('kind', 'clinic')->value('id');
        $product = Product::where('allow_loose', true)->whereHas('stocks', fn ($q) => $q->where('branch_id', $clinicId)->where('quantity', '>', 1))->firstOrFail();
        app(Tenancy::class)->set(null);

        $this->post($this->s.'/pharmacy/clinic', [
            'patient_name' => 'Test Patient', 'patient_phone' => '0300-0000001', 'doctor_id' => $doctor->id, 'fee' => 600,
            'items' => [['product_id' => $product->id, 'mode' => 'loose', 'loose_qty' => 10, 'unit_price' => $product->loose_price]],
            'payment_method' => 'cash',
        ])->assertRedirect();

        $this->tenantScope();
        $v = ClinicVisit::latest('id')->first();
        $total = 600 + 10 * $product->loose_price;
        $this->assertEquals($total, $v->total);
        $this->assertEqualsWithDelta($total * 0.6, $v->doctor_share, 0.01);
        $this->assertEqualsWithDelta($total * 0.4, $v->shop_share, 0.01);
        $this->assertNotNull($v->customer_id);
    }

    public function test_token_then_checkout_with_notes_and_follow_up(): void
    {
        $this->as();
        $this->tenantScope();
        $doctor = Doctor::where('name', 'Dr. Sana Iqbal')->first();
        $clinicId = \App\Models\Branch::where('kind', 'clinic')->value('id');
        $product = Product::where('allow_loose', true)->whereHas('stocks', fn ($q) => $q->where('branch_id', $clinicId)->where('quantity', '>', 1))->firstOrFail();
        $cashBefore = Account::where('type', 'cash')->first()->balance();
        app(Tenancy::class)->set(null);

        // Step 1: token at reception, nothing billed
        $this->post($this->s.'/pharmacy/clinic/token', [
            'patient_name' => 'Token Patient', 'patient_phone' => '0300-7777777', 'patient_age' => 34, 'patient_gender' => 'female', 'doctor_id' => $doctor->id,
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->tenantScope();
        $v = ClinicVisit::latest('id')->first();
        $this->assertSame('waiting', $v->status);
        $this->assertEquals(0, $v->total);
        $this->assertEqualsWithDelta($cashBefore, Account::where('type', 'cash')->first()->balance(), 0.01);
        app(Tenancy::class)->set(null);

        $this->get($this->s.'/pharmacy/clinic/'.$v->id)->assertOk();
        $this->get($this->s.'/pharmacy/clinic/'.$v->id.'/checkout')->assertOk();
        $this->get($this->s.'/pharmacy/clinic')->assertOk();

        // Step 2: checkout with notes, medicine and next check-up
        $this->post($this->s.'/pharmacy/clinic/'.$v->id.'/complete', [
            'fee' => 500, 'complaint' => 'Headache', 'doctor_notes' => 'Better rest', 'prescription' => '4 drops 3 times', 'advice' => 'Kali Phos 6X after 10 days',
            'follow_up_date' => now()->addDays(7)->toDateString(),
            'items' => [['product_id' => $product->id, 'mode' => 'loose', 'loose_qty' => 10, 'unit_price' => $product->loose_price]],
            'payment_method' => 'cash',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->tenantScope();
        $v->refresh();
        $total = 500 + 10 * $product->loose_price;
        $this->assertSame('completed', $v->status);
        $this->assertEquals($total, $v->total);
        $this->assertEqualsWithDelta($total * 0.6, $v->doctor_share, 0.01);
        $this->assertSame('Kali Phos 6X after 10 days', $v->advice);
        $this->assertNotNull($v->follow_up_date);
        $this->assertNotNull($v->sale_id);
        $this->assertEqualsWithDelta($cashBefore + $total, Account::where('type', 'cash')->first()->balance(), 0.01);
        app(Tenancy::class)->set(null);

        $this->get($this->s.'/pharmacy/clinic/'.$v->id)->assertOk();
        $this->post($this->s.'/pharmacy/clinic/'.$v->id.'/sent', ['kind' => 'reminder'])->assertRedirect();
        $this->post($this->s.'/pharmacy/clinic/'.$v->id.'/complete', ['payment_method' => 'cash'])->assertSessionHasErrors('visit');

        // A token can be cancelled when the patient leaves
        $this->post($this->s.'/pharmacy/clinic/token', ['patient_name' => 'Gone', 'doctor_id' => $doctor->id])->assertRedirect();
        $this->tenantScope();
        $w = ClinicVisit::latest('id')->first();
        app(Tenancy::class)->set(null);
        $this->post($this->s.'/pharmacy/clinic/'.$w->id.'/cancel')->assertRedirect();
        $this->tenantScope();
        $this->assertSame('cancelled', $w->fresh()->status);
        $this->assertNotNull(ClinicVisit::find($v->id)->reminder_sent_at);
    }

    public function test_transfer_moves_batches_to_clinic(): void
    {
        $this->as();
        $this->tenantScope();
        $shopId = \App\Models\Branch::where('kind', 'shop')->value('id');
        $clinicId = \App\Models\Branch::where('kind', 'clinic')->value('id');
        $product = Product::whereHas('stocks', fn ($q) => $q->where('branch_id', $shopId)->where('quantity', '>', 3))->firstOrFail();
        $clinicBefore = (float) ProductBatch::where('product_id', $product->id)->where('branch_id', $clinicId)->sum('quantity');
        app(Tenancy::class)->set(null);

        $this->post($this->s.'/transfers', ['from_branch_id' => $shopId, 'to_branch_id' => $clinicId, 'transfer_date' => now()->toDateString(), 'items' => [['product_id' => $product->id, 'quantity' => 2]]])->assertRedirect();

        $this->tenantScope();
        $this->assertEqualsWithDelta($clinicBefore + 2, (float) ProductBatch::where('product_id', $product->id)->where('branch_id', $clinicId)->sum('quantity'), 0.001);
    }

    public function test_item_discount_net_balance_oldest_batch_and_catalog_import(): void
    {
        $this->as();
        $this->tenantScope();
        $shopId = $this->owner->branch_id;
        $tenantId = $this->owner->tenant_id;
        $product = Product::whereHas('stocks', fn ($q) => $q->where('branch_id', $shopId)->where('quantity', '>', 3))->where('price', '>', 0)->firstOrFail();

        // two batches: the older one (no expiry) must be sold first
        ProductBatch::where('product_id', $product->id)->where('branch_id', $shopId)->update(['created_at' => now()->subDays(30)]);
        $stockNow = (float) Stock::where('product_id', $product->id)->where('branch_id', $shopId)->value('quantity');
        app(\App\Services\StockService::class)->move($product->id, $shopId, 5, 'purchase', 'TEST', batches: [['batch_no' => 'NEWER', 'exp_date' => now()->addMonths(2)->toDateString(), 'qty' => 5]]);
        // same order the stock service uses: arrival date, then expiry (none last), then id
        $oldest = ProductBatch::where('product_id', $product->id)->where('branch_id', $shopId)->where('quantity', '>', 0)->get()
            ->sortBy(fn ($b) => [$b->created_at?->timestamp ?? 0, $b->exp_date ? $b->exp_date->timestamp : PHP_INT_MAX, $b->id])->first();
        $customer = Customer::create(['name' => 'Ledger Customer', 'phone' => '0300-9998887']);
        app(Tenancy::class)->set(null);

        $res = $this->postJson($this->s.'/pos', [
            'customer_id' => $customer->id,
            'items' => [['product_id' => $product->id, 'quantity' => 2, 'unit_price' => $product->price, 'discount_percent' => 10]],
            'payment_method' => 'cash', 'paid_amount' => 0,
        ])->assertOk();

        $gross = round(2 * $product->price, 2);
        $net = round($gross * 0.9, 2);
        $this->assertEqualsWithDelta($net, $res->json('sale.grand_total'), 0.01);
        $this->assertEqualsWithDelta($net, $res->json('sale.customer_balance'), 0.01);
        $this->tenantScope();
        $item = \App\Models\SaleItem::where('sale_id', $res->json('sale.id'))->first();
        $this->assertEquals(10, $item->discount_percent);
        $this->assertEqualsWithDelta($gross - $net, $item->discount_amount, 0.01);
        $this->assertSame($oldest->batch_no, $item->batch_info[0]['batch_no']);
        $this->assertNotSame('NEWER', $item->batch_info[0]['batch_no']);
        $this->assertNull(Customer::ledgerBalance(null));
        app(Tenancy::class)->set(null);

        $this->get($this->s.'/sales/'.$res->json('sale.id'))->assertOk();
        $this->get($this->s.'/sales/'.$res->json('sale.id').'/receipt')->assertOk();
        $this->get($this->s.'/pos/lookup?q='.urlencode(substr($product->name, 0, 5)))->assertOk()->assertJsonStructure(['products' => [['id', 'batch']]]);
        $this->get($this->s.'/products/search?q='.urlencode($product->sku).'&limit=30')->assertOk()->assertJsonPath('products.0.id', $product->id);
        $this->get($this->s.'/products/labels')->assertOk();

        // catalog import from the client's Excel data
        $rows = [
            ['c' => 'MK.RU 30 30ML', 'n' => 'MK.RU ARNICA MONTANA 30 30ML', 'p' => 250, 'q' => 3, 'm' => 1],
            ['c' => 'MK.RU 30 30ML', 'n' => 'MK.RU BELLADONNA 30 30ML', 'p' => 250, 'q' => 0, 'm' => 1],
            ['c' => 'WS.DA', 'n' => 'WS.DA ALFALFA TONIC 450ML', 'p' => 1200, 'q' => 2, 'm' => 0],
        ];
        $r = app(\App\Services\Pharmacy\CatalogImporter::class)->import($tenantId, $rows, 'TT');
        $this->assertSame(3, $r['products']);
        $this->assertSame(2, $r['with_stock']);
        $this->tenantScope();
        $arnica = Product::where('sku', 'TT-00001')->firstOrFail();
        $this->assertSame('MK.RU 30 30ML', $arnica->category->name);
        $this->assertEquals(3, $arnica->reorder_quantity);
        $this->assertEquals(3, (float) Stock::where('product_id', $arnica->id)->value('quantity'));
        $this->assertEquals(3, (float) ProductBatch::where('product_id', $arnica->id)->sum('quantity'));
        $this->assertTrue(is_file(database_path('data/friends-products.json.gz')));
        $this->assertGreaterThan(10000, count(\App\Services\Pharmacy\CatalogImporter::load(database_path('data/friends-products.json.gz'))));
    }

    public function test_demo_data_removal_keeps_only_client_catalog(): void
    {
        $tenantId = $this->owner->tenant_id;
        app(\App\Services\Pharmacy\CatalogImporter::class)->import($tenantId, [
            ['c' => 'MK.RU 30 30ML', 'n' => 'MK.RU ARNICA MONTANA 30 30ML', 'p' => 250, 'q' => 3, 'm' => 1],
            ['c' => 'WS.DA', 'n' => 'WS.DA ALFALFA TONIC 450ML', 'p' => 1200, 'q' => 0, 'm' => 0],
        ], 'FH');
        $this->assertGreaterThan(0, \Illuminate\Support\Facades\DB::table('sales')->where('tenant_id', $tenantId)->count());

        (require database_path('migrations/2026_12_19_000004_friends_remove_demo_data.php'))->up();

        $this->assertSame(2, \Illuminate\Support\Facades\DB::table('products')->where('tenant_id', $tenantId)->count());
        $this->assertSame(0, \Illuminate\Support\Facades\DB::table('products')->where('tenant_id', $tenantId)->where('sku', 'not like', 'FH-%')->count());
        $this->assertSame(2, \Illuminate\Support\Facades\DB::table('categories')->where('tenant_id', $tenantId)->count());
        foreach (['sales', 'purchases', 'clinic_visits', 'account_entries', 'expenses', 'customers', 'suppliers'] as $t) {
            $this->assertSame(0, \Illuminate\Support\Facades\DB::table($t)->where('tenant_id', $tenantId)->count(), $t);
        }
        $this->assertEquals(3, (float) \Illuminate\Support\Facades\DB::table('stocks')->where('tenant_id', $tenantId)->sum('quantity'));
        $this->assertEquals(3, (float) \Illuminate\Support\Facades\DB::table('product_batches')->where('tenant_id', $tenantId)->sum('quantity'));
        $this->assertGreaterThan(0, \Illuminate\Support\Facades\DB::table('users')->where('tenant_id', $tenantId)->count());

        $this->as();
        foreach (['/dashboard', '/pos', '/products', '/sales', '/pharmacy/clinic', '/pharmacy/clinic/desk', '/pharmacy/accounts', '/pharmacy/reports/combined', '/pharmacy/reports/growth', '/pharmacy/batches', '/pharmacy/reorder'] as $u) {
            $this->get($this->s.$u)->assertOk();
        }
    }

    public function test_transaction_reset_clears_test_bills_and_restores_stock(): void
    {
        $tid = $this->owner->tenant_id;
        $DB = \Illuminate\Support\Facades\DB::class;
        $opening = (float) $DB::table('stock_movements')->where('tenant_id', $tid)->where('type', 'opening')->sum('quantity');
        $this->assertGreaterThan(0, $DB::table('sales')->where('tenant_id', $tid)->count());

        app(\App\Services\Pharmacy\TransactionReset::class)->run($tid);

        foreach (['sales', 'sale_returns', 'purchases', 'clinic_visits', 'account_entries', 'payments', 'transfers'] as $t) {
            $this->assertSame(0, $DB::table($t)->where('tenant_id', $tid)->count(), $t);
        }
        $this->assertEqualsWithDelta($opening, (float) $DB::table('stocks')->where('tenant_id', $tid)->sum('quantity'), 0.01);
        $this->assertEqualsWithDelta($opening, (float) $DB::table('product_batches')->where('tenant_id', $tid)->sum('quantity'), 0.01);
        $this->assertGreaterThan(0, $DB::table('products')->where('tenant_id', $tid)->count());
        $this->assertGreaterThan(0, $DB::table('customers')->where('tenant_id', $tid)->count());

        $this->as();
        $this->get($this->s.'/dashboard')->assertOk();
        $this->get($this->s.'/pharmacy/reports/combined')->assertOk();
    }

    public function test_client_edits_opening_balance_discounts_clinic_units_and_keep_stock_reset(): void
    {
        $DB = \Illuminate\Support\Facades\DB::class;
        $tid = $this->owner->tenant_id;
        $this->as();

        // customer with an opening balance, then a payment on account
        $this->post($this->s.'/customers', ['name' => 'Old Party', 'phone' => '0300-1112223', 'opening_balance' => 5000])->assertRedirect()->assertSessionHasNoErrors();
        $this->tenantScope();
        $c = Customer::where('name', 'Old Party')->firstOrFail();
        $this->assertEquals(5000, Customer::ledgerBalance($c->id));
        app(Tenancy::class)->set(null);
        $this->post($this->s.'/pharmacy/customers/'.$c->id.'/payment', ['amount' => 1500, 'method' => 'cash', 'paid_on' => now()->toDateString()])->assertSessionHasNoErrors();
        $res = $this->get($this->s.'/pharmacy/customers/'.$c->id.'/statement')->assertOk();
        $rows = $res->viewData('page')['props']['rows'];
        // newest first: the payment on top, the opening balance at the bottom
        $this->assertSame('Opening balance', end($rows)['type']);
        $this->assertStringStartsWith('Received on account', $rows[0]['type']);
        $this->assertEquals(3500, $res->viewData('page')['props']['balance']);
        $this->tenantScope();
        $this->assertEquals(3500, Customer::ledgerBalance($c->id));
        $aging = app(\App\Services\Pharmacy\PharmacyReports::class)->customerAging();
        $this->assertEquals(3500, collect($aging['rows'])->firstWhere('customer_id', $c->id)['balance']);
        app(Tenancy::class)->set(null);

        $this->post($this->s.'/suppliers', ['name' => 'Old Supplier', 'opening_balance' => 8000])->assertSessionHasNoErrors();
        $this->tenantScope();
        $sup = Supplier::where('name', 'Old Supplier')->firstOrFail();
        $this->assertEquals(8000, Supplier::ledgerBalance($sup->id));
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/pharmacy/suppliers/'.$sup->id.'/statement')->assertOk();
        $this->get($this->s.'/pharmacy/reports/suppliers')->assertOk();

        // category discount + rupee discount on one line
        $this->tenantScope();
        $shopId = $this->owner->branch_id;
        $product = Product::whereHas('stocks', fn ($q) => $q->where('branch_id', $shopId)->where('quantity', '>', 2))->where('price', '>', 100)->whereNotNull('category_id')->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->put($this->s.'/catalog/categories/'.$product->category_id, ['name' => 'Disc Cat', 'discount_percent' => 15])->assertSessionHasNoErrors();
        $this->tenantScope();
        $this->assertEquals(15, \App\Models\Category::find($product->category_id)->discount_percent);
        // purchase discount: cost = sale price - 15%
        $this->assertEqualsWithDelta(round($product->price * 0.85, 2), (float) Product::find($product->id)->cost_price, 0.01);
        app(Tenancy::class)->set(null);

        // quick stock count on Stock levels (only when switched on)
        $this->postJson($this->s.'/stock/quick-set', ['product_id' => $product->id, 'branch_id' => $shopId, 'quantity' => 7])->assertForbidden();
        $this->post($this->s.'/stock/quick-edit')->assertRedirect();
        $this->get($this->s.'/stock')->assertOk();
        $this->postJson($this->s.'/stock/quick-set', ['product_id' => $product->id, 'branch_id' => $shopId, 'quantity' => 7])->assertOk()->assertJsonPath('changed', true);
        $this->tenantScope();
        $this->assertEquals(7, (float) Stock::where('product_id', $product->id)->where('branch_id', $shopId)->value('quantity'));
        $this->assertEquals(7, (float) ProductBatch::where('product_id', $product->id)->where('branch_id', $shopId)->sum('quantity'));
        $this->assertTrue(\App\Models\Adjustment::where('reason', 'count_correction')->exists());
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/pos')->assertOk();
        $sale = $this->postJson($this->s.'/pos', ['items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => $product->price, 'discount_amount' => 50]], 'payment_method' => 'cash', 'paid_amount' => $product->price])->assertOk();
        $this->assertEqualsWithDelta($product->price - 50, $sale->json('sale.grand_total'), 0.01);
        $this->assertEqualsWithDelta(50 / $product->price * 100, $sale->json('sale.items.0.discount_percent'), 0.02);

        // clinic: tablets and syrup only, no medicine inventory
        $doctor = Doctor::first();
        $this->post($this->s.'/pharmacy/clinic/token', ['patient_name' => 'Unit Patient', 'doctor_id' => $doctor->id])->assertSessionHasNoErrors();
        $this->tenantScope();
        $v = ClinicVisit::latest('id')->first();
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/pharmacy/clinic/'.$v->id.'/checkout')->assertOk();
        $this->post($this->s.'/pharmacy/clinic/'.$v->id.'/complete', ['fee' => 500, 'items' => [], 'med_tablets' => 4, 'med_syrup_ml' => 30, 'med_syrup_qty' => 3, 'med_syrup_rate' => 600, 'payment_method' => 'cash'])->assertSessionHasNoErrors();
        $this->tenantScope();
        $v->refresh();
        $this->assertSame(4, (int) $v->med_tablets);
        $this->assertSame(30, (int) $v->med_syrup_ml);
        $this->assertEquals(2300, $v->total); // fee 500 + 3 bottles x 600
        $this->assertEquals(1800, $v->medicine_total);
        $this->assertNull($v->sale_id);
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/pharmacy/clinic/'.$v->id)->assertOk();

        // loose medicine straight from the desk, no doctor and no fee
        $this->post($this->s.'/pharmacy/clinic', ['items' => [], 'med_tablets' => 30, 'med_tablets_qty' => 2, 'med_tablets_rate' => 250, 'payment_method' => 'cash'])->assertSessionHasNoErrors();
        $this->tenantScope();
        $loose = ClinicVisit::latest('id')->first();
        $this->assertNull($loose->doctor_id);
        $this->assertSame('counter', $loose->type);
        $this->assertEquals(500, $loose->total);
        $this->assertSame(30, (int) $loose->med_tablets);
        app(Tenancy::class)->set(null);
        $this->post($this->s.'/pharmacy/clinic', ['items' => [], 'payment_method' => 'cash'])->assertSessionHasErrors('items');

        // market purchase is unpaid (supplier balance) unless ticked
        $this->postJson($this->s.'/pharmacy/market-purchase', ['product_id' => $product->id, 'quantity' => 1, 'unit_cost' => 120])->assertOk();
        $this->tenantScope();
        $this->assertSame('unpaid', \App\Models\Purchase::latest('id')->first()->payment_status);
        app(Tenancy::class)->set(null);

        // counter staff do not get monthly sales / profit
        $this->as('counter@friendshomoeo.com');
        $page = $this->get($this->s.'/dashboard')->assertOk()->viewData('page')['props'];
        $this->assertFalse($page['finance']);
        $this->assertNull($page['stats']['month_sales']);
        $this->assertNull($page['stats']['month_profit']);

        // go-live refresh keeps stock exactly
        $stockBefore = (float) $DB::table('stocks')->where('tenant_id', $tid)->sum('quantity');
        $batchesBefore = (float) $DB::table('product_batches')->where('tenant_id', $tid)->sum('quantity');
        $productsBefore = $DB::table('products')->where('tenant_id', $tid)->count();
        app(\App\Services\Pharmacy\TransactionReset::class)->runKeepStock($tid);
        $this->assertEqualsWithDelta($stockBefore, (float) $DB::table('stocks')->where('tenant_id', $tid)->sum('quantity'), 0.001);
        $this->assertEqualsWithDelta($batchesBefore, (float) $DB::table('product_batches')->where('tenant_id', $tid)->sum('quantity'), 0.001);
        $this->assertSame($productsBefore, $DB::table('products')->where('tenant_id', $tid)->count());
        foreach (['sales', 'purchases', 'clinic_visits', 'payments', 'account_entries', 'customers', 'suppliers', 'expenses'] as $t) {
            $this->assertSame(0, $DB::table($t)->where('tenant_id', $tid)->count(), $t);
        }
        $this->as();
        foreach (['/dashboard', '/pos', '/pharmacy/reports/combined', '/pharmacy/reports/customers', '/pharmacy/clinic/desk'] as $u) {
            $this->get($this->s.$u)->assertOk();
        }
    }

    public function test_profit_uses_market_purchase_cost_of_the_batch_sold(): void
    {
        $this->as();
        $this->tenantScope();
        $shopId = $this->owner->branch_id;
        $product = Product::whereHas('stocks', fn ($q) => $q->where('branch_id', $shopId))->where('price', '>', 300)->firstOrFail();
        $product->update(['cost_price' => 170]);
        ProductBatch::where('product_id', $product->id)->update(['quantity' => 0]);
        Stock::where('product_id', $product->id)->update(['quantity' => 0]);
        app(Tenancy::class)->set(null);

        $this->postJson($this->s.'/pharmacy/market-purchase', ['product_id' => $product->id, 'quantity' => 1, 'unit_cost' => 250])->assertOk();
        $sale = $this->postJson($this->s.'/pos', ['items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => $product->price]], 'payment_method' => 'cash', 'paid_amount' => $product->price])->assertOk();

        $this->tenantScope();
        $item = \App\Models\SaleItem::where('sale_id', $sale->json('sale.id'))->first();
        $this->assertEquals(250, (float) $item->cost_price);
        $this->assertEquals(250, (float) \App\Models\Sale::find($sale->json('sale.id'))->cost_total);
        $this->assertEquals(170, (float) Product::find($product->id)->cost_price); // company cost unchanged
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/reports/products')->assertOk();
        $this->get($this->s.'/pharmacy/clinic/desk')->assertOk();
    }

    public function test_market_purchase_expense_partners_and_write_off(): void
    {
        $this->as();
        $this->tenantScope();
        $product = Product::first();
        $cash = Account::where('type', 'cash')->first();
        $branch = $this->owner->branch_id;
        $expired = ProductBatch::where('quantity', '>', 0)->where('exp_date', '<', now()->toDateString())->first();
        app(Tenancy::class)->set(null);

        $this->postJson($this->s.'/pharmacy/market-purchase', ['product_id' => $product->id, 'quantity' => 2, 'unit_cost' => 100, 'paid' => true])->assertOk()->assertJsonPath('product.id', $product->id);
        $this->post($this->s.'/pharmacy/expenses', ['category' => 'Tea & Refreshments', 'expense_date' => now()->toDateString(), 'amount' => 500, 'branch_id' => $branch, 'account_id' => $cash->id])->assertRedirect();
        $this->post($this->s.'/pharmacy/partners', ['partners' => [['name' => 'Owner', 'role' => 'owner', 'share_percent' => 70], ['name' => 'Partner', 'role' => 'partner', 'share_percent' => 30]]])->assertRedirect();
        $this->post($this->s.'/pharmacy/partners', ['partners' => [['name' => 'Owner', 'role' => 'owner', 'share_percent' => 70]]])->assertSessionHasErrors('partners');
        if ($expired) {
            $this->post($this->s.'/pharmacy/batches/'.$expired->id.'/write-off', ['reason' => 'expired'])->assertRedirect();
            $this->tenantScope();
            $this->assertEquals(0, $expired->fresh()->quantity);
        }
        $this->tenantScope();
        $this->assertGreaterThan(0, \App\Models\AuditLog::where('action', 'like', 'expense.%')->count());
    }

    public function test_cashier_cannot_open_accounts_or_activity(): void
    {
        $this->as('counter@friendshomoeo.com');
        $this->get($this->s.'/pharmacy/accounts')->assertForbidden();
        $this->get($this->s.'/pharmacy/activity')->assertForbidden();
        $this->get($this->s.'/pos')->assertOk();
    }

    public function test_party_lists_and_dashboard_include_opening_balance(): void
    {
        $this->as();
        $this->post($this->s.'/suppliers', ['name' => 'Opening Supplier', 'opening_balance' => 7823])->assertRedirect();
        $this->post($this->s.'/customers', ['name' => 'Opening Customer', 'opening_balance' => 500])->assertRedirect();

        $sup = $this->get($this->s.'/suppliers?search=Opening+Supplier')->assertOk()->viewData('page')['props']['parties']['data'][0];
        $this->assertEquals(7823, $sup['balance_due']);
        $cus = $this->get($this->s.'/customers?search=Opening+Customer')->assertOk()->viewData('page')['props']['parties']['data'][0];
        $this->assertEquals(500, $cus['balance_due']);

        $page = $this->get($this->s.'/dashboard')->assertOk()->viewData('page')['props'];
        $this->assertGreaterThanOrEqual(500, $page['stats']['receivables']);
        $this->assertGreaterThanOrEqual(7823, $page['pharmacy']['supplier_due']);
        $this->assertTrue($page['tenant']['settings']['show_paisa']);
    }

    public function test_owner_corrections_new_market_medicine_rates_import_and_order_sheet(): void
    {
        $this->as();
        $this->tenantScope();
        $branchId = $this->owner->branch_id;
        app(Tenancy::class)->set(null);

        // medicine not in the system: created from the market purchase, then in stock
        $res = $this->postJson($this->s.'/pharmacy/market-purchase', ['new_name' => 'Brand New Drops', 'new_price' => 400, 'quantity' => 2, 'unit_cost' => 300])
            ->assertOk()->assertJsonPath('product.name', 'Brand New Drops');
        $pid = $res->json('product.id');
        $this->tenantScope();
        $this->assertEquals(2, (float) Stock::where('product_id', $pid)->where('branch_id', $branchId)->value('quantity'));
        $purchase = \App\Models\Purchase::where('reference', $res->json('purchase'))->firstOrFail();
        $local = $purchase->supplier_id;
        $other = Supplier::create(['name' => 'Right Supplier']);
        app(Tenancy::class)->set(null);

        // wrong supplier -> fixed; then the customer did not take it -> cancel puts stock back
        $this->post($this->s.'/pharmacy/purchases/'.$purchase->id.'/supplier', ['supplier_id' => $other->id])->assertSessionHasNoErrors();
        $this->tenantScope();
        $this->assertEquals($other->id, $purchase->fresh()->supplier_id);
        app(Tenancy::class)->set(null);
        $this->post($this->s.'/pharmacy/purchases/'.$purchase->id.'/cancel')->assertRedirect();
        $this->tenantScope();
        $this->assertNull(\App\Models\Purchase::find($purchase->id));
        $this->assertEquals(0, (float) Stock::where('product_id', $pid)->where('branch_id', $branchId)->value('quantity'));
        $this->assertEquals(0, Supplier::ledgerBalance($other->id));
        app(Tenancy::class)->set(null);

        // supplier payment posted by mistake -> undo
        $this->post($this->s.'/pharmacy/suppliers/'.$local.'/payment', ['amount' => 500, 'method' => 'cash', 'paid_on' => now()->toDateString()])->assertSessionHasNoErrors();
        $this->tenantScope();
        $before = Supplier::ledgerBalance($local);
        $pay = \App\Models\Payment::where('payable_type', Supplier::class)->where('payable_id', $local)->latest('id')->firstOrFail();
        $this->assertTrue(\App\Models\AccountEntry::where('source_type', \App\Models\Payment::class)->where('source_id', $pay->id)->exists());
        app(Tenancy::class)->set(null);
        $this->delete($this->s.'/pharmacy/payments/'.$pay->id)->assertSessionHasNoErrors();
        $this->tenantScope();
        $this->assertEquals($before + 500, Supplier::ledgerBalance($local));
        $this->assertFalse(\App\Models\AccountEntry::where('source_type', \App\Models\Payment::class)->where('source_id', $pay->id)->exists());
        app(Tenancy::class)->set(null);

        // new rate from the POS
        $this->postJson($this->s.'/pharmacy/pos/price', ['product_id' => $pid, 'price' => 450])->assertOk();
        $this->tenantScope();
        $this->assertEquals(450, (float) Product::find($pid)->price);
        app(Tenancy::class)->set(null);

        // bulk import: one update (by name), one new with stock
        $csv = "name,company,category,cost,price,qty\nBrand New Drops,SBL,Drops,310,480,\nImported Tonic,SBL,Tonics,100,150,5\n";
        $file = \Illuminate\Http\UploadedFile::fake()->createWithContent('rates.csv', $csv);
        $this->post($this->s.'/products/import', ['file' => $file])->assertSessionHasNoErrors()->assertSessionHas('success');
        $this->tenantScope();
        $this->assertEquals(480, (float) Product::find($pid)->price);
        $tonic = Product::where('name', 'Imported Tonic')->firstOrFail();
        $this->assertEquals(5, (float) Stock::where('product_id', $tonic->id)->where('branch_id', $branchId)->value('quantity'));
        $brand = \App\Models\Brand::where('name', 'SBL')->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->get($this->s.'/products/import-template')->assertOk();

        // order sheet by company
        $page = $this->get($this->s.'/pharmacy/reorder?brand_id='.$brand->id)->assertOk()->viewData('page')['props'];
        $this->assertGreaterThanOrEqual(2, $page['builder']['count']);

        // only the owner can undo
        $this->post($this->s.'/pharmacy/suppliers/'.$local.'/payment', ['amount' => 100, 'method' => 'cash', 'paid_on' => now()->toDateString()])->assertSessionHasNoErrors();
        $this->tenantScope();
        $pay2 = \App\Models\Payment::where('payable_type', Supplier::class)->where('payable_id', $local)->latest('id')->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->as('counter@friendshomoeo.com');
        $this->delete($this->s.'/pharmacy/payments/'.$pay2->id)->assertForbidden();
        $this->post($this->s.'/stock/quick-edit')->assertForbidden();
    }
}

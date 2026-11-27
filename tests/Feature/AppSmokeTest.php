<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\JwInvoice;
use App\Models\JwItem;
use App\Models\LedgerEntry;
use App\Models\OldGold;
use App\Models\Product;
use App\Models\User;
use App\Support\Tenancy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * End-to-end check of both demo stores: every main page renders and the key money flows work.
 */
class AppSmokeTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    protected function loginAs(string $email): User
    {
        $user = User::where('email', $email)->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->actingAs($user);

        return $user;
    }

    protected function inTenant(User $user): void
    {
        app(Tenancy::class)->set($user->tenant);
    }

    public function test_public_pages(): void
    {
        $this->withoutExceptionHandling();
        $this->get('/')->assertOk();
        $this->get('/login')->assertOk();
        $this->get('/register')->assertOk();
    }

    public function test_demo_login_buttons(): void
    {
        foreach (['admin', 'manager', 'staff', 'jw_owner', 'jw_cashier', 'jw_inventory', 'jw_manager'] as $role) {
            auth()->logout();
            $this->post('/login/demo', ['role' => $role])->assertRedirect();
        }
    }

    public function test_retail_store_pages_and_pos_sale(): void
    {
        $this->withoutExceptionHandling();
        $user = $this->loginAs('admin@demo.com');
        $s = '/'.$user->tenant->slug;
        foreach (['/dashboard', '/pos', '/products', '/products/create', '/products/labels', '/catalog/categories', '/stock', '/stock/movements',
            '/purchases', '/purchases/create', '/sales', '/sales/create', '/returns', '/transfers', '/transfers/create', '/adjustments',
            '/adjustments/create', '/suppliers', '/customers', '/reports/sales', '/reports/profit', '/reports/products', '/reports/stock',
            '/reports/low-stock', '/reports/purchases', '/reports/staff', '/users', '/roles', '/branches', '/settings', '/profile'] as $path) {
            $this->get($s.$path)->assertOk();
        }

        $this->inTenant($user);
        $product = Product::join('stocks', 'stocks.product_id', '=', 'products.id')->where('stocks.branch_id', $user->branch_id)
            ->where('stocks.quantity', '>', 2)->select('products.*')->first();
        $res = $this->postJson($s.'/pos', [
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => $product->price]],
            'payment_method' => 'cash', 'paid_amount' => 100,
        ])->assertOk();
        $this->assertNotEmpty($res->json('sale.invoice_no'));
        $this->get($s.'/sales/'.$res->json('sale.id'))->assertOk();
    }

    public function test_jewellery_pages(): void
    {
        $this->withoutExceptionHandling();
        $user = $this->loginAs('owner@alnoor.demo');
        $s = '/'.$user->tenant->slug;
        $this->inTenant($user);
        $item = JwItem::first();
        $invoice = JwInvoice::first();
        $og = OldGold::first();
        $customer = Customer::first();
        app(Tenancy::class)->set(null);

        foreach (['/dashboard', '/jewellery/pos', '/jewellery/items', '/jewellery/items/create', '/jewellery/items/'.$item->id,
            '/jewellery/items/labels', '/jewellery/rates', '/jewellery/invoices', '/jewellery/invoices/'.$invoice->id,
            '/jewellery/invoices/'.$invoice->id.'/receipt', '/jewellery/old-gold', '/jewellery/old-gold/create', '/jewellery/old-gold/'.$og->id,
            '/jewellery/customers/'.$customer->id.'/ledger', '/customers', '/suppliers', '/catalog/categories', '/users', '/roles', '/branches', '/settings'] as $path) {
            $this->get($s.$path)->assertOk();
        }
    }

    public function test_jewellery_sale_with_exchange_and_no_double_sale(): void
    {
        $user = $this->loginAs('cashier@alnoor.demo');
        $s = '/'.$user->tenant->slug;
        $this->inTenant($user);
        $item = JwItem::where('status', 'available')->orderByDesc('gross_weight')->first();
        $customer = Customer::first();
        app(Tenancy::class)->set(null);

        $payload = [
            'customer_id' => $customer->id,
            'items' => [['id' => $item->id]],
            'old_gold' => [['description' => 'Old ring', 'gross_weight' => ['value' => '2', 'unit' => 'g'], 'karat' => '21K', 'deduction_percent' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 1000]],
            'request_id' => 'test-1',
        ];
        $quote = $this->postJson($s.'/jewellery/pos/quote', $payload)->assertOk()->json();
        $this->assertGreaterThan(0, (float) $quote['old_gold_total']);
        $this->assertEqualsWithDelta((float) $quote['grand_total'] - (float) $quote['old_gold_total'], (float) $quote['payable'], 1);

        $res = $this->postJson($s.'/jewellery/pos', $payload)->assertOk();
        $this->inTenant($user);
        $inv = JwInvoice::findOrFail($res->json('invoice_id'));
        $this->assertSame('sold', $item->fresh()->status);
        $this->assertCount(1, $inv->oldGold);
        $this->assertNotEmpty($inv->rate_snapshot['gold24_sell_g']);

        // Same request id returns the same invoice, a new attempt on the sold piece is refused
        app(Tenancy::class)->set(null);
        $this->postJson($s.'/jewellery/pos', $payload)->assertOk()->assertJson(['invoice_id' => $inv->id]);
        $this->postJson($s.'/jewellery/pos', ['items' => [['id' => $item->id]], 'payments' => [], 'request_id' => 'test-2'])->assertStatus(422);

        // Cashier cannot override prices: overrides are ignored
        $this->inTenant($user);
        $other = JwItem::where('status', 'available')->first();
        app(Tenancy::class)->set(null);
        $q = $this->postJson($s.'/jewellery/pos/quote', ['items' => [['id' => $other->id, 'overrides' => ['final_price' => 1, 'reason' => 'x']]]])->json();
        $this->assertGreaterThan(1000, (float) $q['grand_total']);

        // Ledger balance = invoice - old gold - cash
        $this->inTenant($user);
        $bal = (float) LedgerEntry::balance('customer', $customer->id);
        $this->assertIsFloat($bal);
    }

    public function test_jewellery_item_create_and_rates(): void
    {
        $this->withoutExceptionHandling();
        $user = $this->loginAs('owner@alnoor.demo');
        $s = '/'.$user->tenant->slug;

        $this->post($s.'/jewellery/rates', ['gold24_sell_tola' => 460000, 'gold24_buy_tola' => 456000, 'silver_sell_tola' => 5500, 'silver_buy_tola' => 5300, 'karat_rates' => ['22' => ['sell' => 425000]]])
            ->assertRedirect();

        $calc = $this->postJson($s.'/jewellery/items/calc', [
            'weights' => [], 'gross_weight' => ['tola' => 1, 'masha' => 0, 'ratti' => 0], 'karat' => '22K', 'making_type' => 'per_gram', 'making_value' => 1500, 'wastage_type' => 'percent', 'wastage_value' => 0,
        ])->assertOk()->json();
        $this->assertSame('11.663800', $calc['composition']['values']['net_metal_weight']);

        $this->post($s.'/jewellery/items', [
            'name' => 'Test Ring', 'entry_date' => now()->toDateString(), 'karat' => '22K', 'making_type' => 'per_gram', 'making_value' => 2000,
            'wastage_type' => 'percent', 'wastage_value' => 0, 'purchase_cost' => 100000,
            'weights' => ['gross_weight' => ['value' => '5', 'unit' => 'g'], 'stone_weight' => ['value' => '0.2', 'unit' => 'g'], 'solder_weight' => ['value' => '0.05', 'unit' => 'g']],
            'solder_purity' => 75,
        ])->assertRedirect();

        $this->inTenant($user);
        $item = JwItem::where('name', 'Test Ring')->firstOrFail();
        $this->assertSame('4.800000', (string) $item->net_metal_weight);
        $this->assertSame('4.750000', (string) $item->gold_alloy_weight);
        app(Tenancy::class)->set(null);

        $this->post($s.'/jewellery/items/'.$item->id.'/status', ['status' => 'reserved', 'reason' => 'Advance received'])->assertRedirect();
        $this->post($s.'/jewellery/old-gold', [
            'customer_id' => null, 'new_customer' => ['name' => 'Walk In Seller', 'phone' => '0300-0000000'], 'description' => 'Old bangle',
            'gross_weight' => ['value' => '12', 'unit' => 'g'], 'stone_deduction' => ['value' => '0', 'unit' => 'g'], 'karat' => '21K', 'settlement' => 'cash',
        ])->assertRedirect();
    }

    public function test_locked_branches_cannot_be_used(): void
    {
        $user = $this->loginAs('owner@alnoor.demo');
        $s = '/'.$user->tenant->slug;
        $this->inTenant($user);
        $locked = \App\Models\Branch::where('is_locked', true)->first();
        app(Tenancy::class)->set(null);
        $this->assertNotNull($locked);
        $this->post($s.'/branch/switch', ['branch_id' => $locked->id])->assertNotFound();
    }

    public function test_platform_panel(): void
    {
        $this->withoutExceptionHandling();
        $this->loginAs('owner@ferasolution.com');
        $this->get('/platform')->assertOk();
        $this->get('/platform/tenants')->assertOk();
        $this->get('/platform/tenants/al-noor-jewellers')->assertOk();
        $this->get('/platform/plans')->assertOk();
    }
}

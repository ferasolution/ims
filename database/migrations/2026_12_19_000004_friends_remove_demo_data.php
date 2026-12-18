<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store goes live with its own catalogue: remove the demo medicines and categories,
 * and the demo bills, purchases, clinic visits and money entries that were built on them.
 * Kept: the client's imported items (FH-xxxxx) with their stock, staff logins, roles, branches, doctors, cash/bank accounts, owner.
 */
return new class extends Migration
{
    public function up(): void
    {
        $t = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $t || ! DB::table('products')->where('tenant_id', $t->id)->where('sku', 'FH-00001')->exists()) {
            return; // only after the client's catalogue is in
        }
        $tid = $t->id;
        @set_time_limit(300);

        DB::transaction(function () use ($tid, $t) {
            $ids = fn (string $table) => DB::table($table)->where('tenant_id', $tid)->pluck('id');

            DB::table('whatsapp_messages')->where('tenant_id', $tid)->delete();
            DB::table('clinic_visits')->where('tenant_id', $tid)->delete();
            DB::table('doctor_payouts')->where('tenant_id', $tid)->delete();
            DB::table('drawings')->where('tenant_id', $tid)->delete();
            DB::table('expenses')->where('tenant_id', $tid)->delete();
            DB::table('account_entries')->where('tenant_id', $tid)->delete();
            DB::table('accounts')->where('tenant_id', $tid)->update(['opening_balance' => 0]);
            DB::table('payments')->where('tenant_id', $tid)->delete();

            $sales = $ids('sales');
            foreach ($sales->chunk(500) as $c) {
                $returns = DB::table('sale_returns')->whereIn('sale_id', $c)->pluck('id');
                DB::table('sale_return_items')->whereIn('sale_return_id', $returns)->delete();
                DB::table('sale_returns')->whereIn('id', $returns)->delete();
                DB::table('sale_items')->whereIn('sale_id', $c)->delete();
            }
            DB::table('sales')->where('tenant_id', $tid)->delete();

            foreach (['purchases' => ['purchase_items', 'purchase_id'], 'transfers' => ['transfer_items', 'transfer_id'], 'adjustments' => ['adjustment_items', 'adjustment_id']] as $parent => [$child, $fk]) {
                foreach ($ids($parent)->chunk(500) as $c) {
                    DB::table($child)->whereIn($fk, $c)->delete();
                }
                DB::table($parent)->where('tenant_id', $tid)->delete();
            }

            // demo medicines (anything that is not from the client's files)
            $demo = DB::table('products')->where('tenant_id', $tid)->where('sku', 'not like', 'FH-%')->pluck('id');
            foreach ($demo->chunk(500) as $c) {
                DB::table('stock_movements')->whereIn('product_id', $c)->delete();
                DB::table('product_batches')->whereIn('product_id', $c)->delete();
                DB::table('stocks')->whereIn('product_id', $c)->delete();
                DB::table('products')->whereIn('id', $c)->delete();
            }
            DB::table('stock_movements')->where('tenant_id', $tid)->where(fn ($q) => $q->whereNull('reference')->orWhere('reference', '!=', 'IMPORT'))->delete();

            // client items: stock back to exactly what their files said (undoes any test bills made since the import)
            $fh = DB::table('products')->where('tenant_id', $tid)->pluck('id');
            foreach ($fh->chunk(500) as $c) {
                DB::table('product_batches')->whereIn('product_id', $c)->delete();
                DB::table('stocks')->whereIn('product_id', $c)->delete();
            }
            $now = now();
            foreach (DB::table('stock_movements')->where('tenant_id', $tid)->where('reference', 'IMPORT')->get(['product_id', 'branch_id', 'quantity'])->chunk(500) as $c) {
                DB::table('stocks')->insert($c->map(fn ($m) => ['tenant_id' => $tid, 'product_id' => $m->product_id, 'branch_id' => $m->branch_id, 'quantity' => $m->quantity, 'created_at' => $now, 'updated_at' => $now])->all());
                DB::table('product_batches')->insert($c->map(fn ($m) => ['tenant_id' => $tid, 'product_id' => $m->product_id, 'branch_id' => $m->branch_id, 'batch_no' => 'OPENING', 'quantity' => $m->quantity, 'cost' => 0, 'created_at' => $now, 'updated_at' => $now])->all());
            }

            $usedCats = DB::table('products')->where('tenant_id', $tid)->whereNotNull('category_id')->distinct()->pluck('category_id');
            DB::table('categories')->where('tenant_id', $tid)->whereNotIn('id', $usedCats)->delete();
            $usedBrands = DB::table('products')->where('tenant_id', $tid)->whereNotNull('brand_id')->distinct()->pluck('brand_id');
            DB::table('brands')->where('tenant_id', $tid)->whereNotIn('id', $usedBrands)->delete();

            // demo customers and suppliers
            DB::table('products')->where('tenant_id', $tid)->update(['supplier_id' => null]);
            DB::table('customers')->where('tenant_id', $tid)->delete();
            DB::table('suppliers')->where('tenant_id', $tid)->delete();

            // demo fixed monthly expenses (rent, salaries) would still be deducted in reports
            $settings = json_decode($t->settings ?? '{}', true) ?: [];
            $settings['recurring_expenses'] = [];
            DB::table('tenants')->where('id', $tid)->update(['settings' => json_encode($settings), 'updated_at' => now()]);
        });
    }

    public function down(): void {}
};

<?php

namespace App\Services\Pharmacy;

use Illuminate\Support\Facades\DB;

/**
 * Clears test bills before a store goes live: sales, returns, purchases, transfers, adjustments,
 * clinic visits, payments and cash/bank entries. Stock goes back to the opening (imported) quantities.
 * Items, categories, customers, suppliers, users and settings stay.
 */
class TransactionReset
{
    public function run(int $tid): void
    {
        @set_time_limit(300);
        DB::transaction(function () use ($tid) {
            $ids = fn (string $table) => DB::table($table)->where('tenant_id', $tid)->pluck('id');

            foreach (['whatsapp_messages', 'clinic_visits', 'doctor_payouts', 'drawings', 'expenses', 'account_entries', 'payments'] as $t) {
                DB::table($t)->where('tenant_id', $tid)->delete();
            }
            foreach ($ids('sales')->chunk(500) as $c) {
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

            // stock back to the opening quantities
            DB::table('stock_movements')->where('tenant_id', $tid)->where(fn ($q) => $q->whereNull('reference')->orWhere('reference', '!=', 'IMPORT'))->where('type', '!=', 'opening')->delete();
            DB::table('product_batches')->where('tenant_id', $tid)->delete();
            DB::table('stocks')->where('tenant_id', $tid)->delete();
            $now = now();
            $opening = DB::table('stock_movements')->where('tenant_id', $tid)->where('type', 'opening')
                ->selectRaw('product_id, branch_id, SUM(quantity) as qty')->groupBy('product_id', 'branch_id')->get();
            foreach ($opening->chunk(500) as $c) {
                DB::table('stocks')->insert($c->map(fn ($m) => ['tenant_id' => $tid, 'product_id' => $m->product_id, 'branch_id' => $m->branch_id, 'quantity' => $m->qty, 'created_at' => $now, 'updated_at' => $now])->all());
                DB::table('product_batches')->insert($c->map(fn ($m) => ['tenant_id' => $tid, 'product_id' => $m->product_id, 'branch_id' => $m->branch_id, 'batch_no' => 'OPENING', 'quantity' => $m->qty, 'cost' => 0, 'created_at' => $now, 'updated_at' => $now])->all());
            }
            DB::table('stock_movements')->where('tenant_id', $tid)->where('type', 'opening')->update(['balance_after' => DB::raw('quantity')]);
        });
    }

    /**
     * Go-live refresh that leaves the inventory exactly as the shop set it: products, categories,
     * stock quantities and batches (and stock transfers / adjustments) stay untouched.
     * Clears bills, returns, purchases, clinic visits, payments, cash/bank entries, expenses,
     * drawings, doctor payouts and, when asked, the practice customers and suppliers.
     */
    public function runKeepStock(int $tid, bool $clearParties = true): void
    {
        @set_time_limit(300);
        DB::transaction(function () use ($tid, $clearParties) {
            $ids = fn (string $table) => DB::table($table)->where('tenant_id', $tid)->pluck('id');

            foreach (['whatsapp_messages', 'clinic_visits', 'doctor_payouts', 'drawings', 'expenses', 'account_entries', 'payments'] as $t) {
                DB::table($t)->where('tenant_id', $tid)->delete();
            }
            foreach ($ids('sales')->chunk(500) as $c) {
                $returns = DB::table('sale_returns')->whereIn('sale_id', $c)->pluck('id');
                DB::table('sale_return_items')->whereIn('sale_return_id', $returns)->delete();
                DB::table('sale_returns')->whereIn('id', $returns)->delete();
                DB::table('sale_items')->whereIn('sale_id', $c)->delete();
            }
            DB::table('sales')->where('tenant_id', $tid)->delete();
            foreach ($ids('purchases')->chunk(500) as $c) {
                DB::table('purchase_items')->whereIn('purchase_id', $c)->delete();
            }
            DB::table('purchases')->where('tenant_id', $tid)->delete();

            // history lines of the cleared documents only; stock quantities are not changed
            DB::table('stock_movements')->where('tenant_id', $tid)->whereIn('type', ['sale', 'sale_return', 'purchase'])->delete();

            if ($clearParties) {
                DB::table('products')->where('tenant_id', $tid)->whereNotNull('supplier_id')->update(['supplier_id' => null]);
                DB::table('customers')->where('tenant_id', $tid)->delete();
                DB::table('suppliers')->where('tenant_id', $tid)->delete();
            }
        });
    }
}

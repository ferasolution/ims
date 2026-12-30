<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store: bills already made took the item's company cost even when the stock sold came
 * from a market purchase at a higher rate, so profit showed too high. Re-cost those lines from the batch
 * they were sold from (batch cost when it has one, otherwise the cost already on the line).
 */
return new class extends Migration
{
    public function up(): void
    {
        $tid = DB::table('tenants')->where('slug', 'friends-homoeo')->value('id');
        if (! $tid) {
            return;
        }
        $saleIds = DB::table('sales')->where('tenant_id', $tid)->pluck('id');
        $touched = [];
        foreach ($saleIds->chunk(500) as $chunk) {
            foreach (DB::table('sale_items')->whereIn('sale_id', $chunk)->whereNotNull('batch_info')->get(['id', 'sale_id', 'quantity', 'cost_price', 'batch_info']) as $it) {
                $taken = json_decode($it->batch_info, true) ?: [];
                $ids = array_filter(array_column($taken, 'batch_id'));
                if (! $ids || $it->quantity <= 0) {
                    continue;
                }
                $costs = DB::table('product_batches')->whereIn('id', $ids)->pluck('cost', 'id');
                $total = 0.0;
                $q = 0.0;
                foreach ($taken as $t) {
                    $c = (float) ($costs[$t['batch_id'] ?? 0] ?? 0);
                    $total += (float) $t['qty'] * ($c > 0 ? $c : (float) $it->cost_price);
                    $q += (float) $t['qty'];
                }
                $unit = $q > 0 ? round($total / $q, 2) : (float) $it->cost_price;
                if (abs($unit - (float) $it->cost_price) > 0.001) {
                    DB::table('sale_items')->where('id', $it->id)->update(['cost_price' => $unit]);
                    $touched[$it->sale_id] = true;
                }
            }
        }
        foreach (array_keys($touched) as $sid) {
            $cost = (float) DB::table('sale_items')->where('sale_id', $sid)->sum(DB::raw('quantity * cost_price'));
            DB::table('sales')->where('id', $sid)->update(['cost_total' => round($cost, 2)]);
        }
    }

    public function down(): void {}
};

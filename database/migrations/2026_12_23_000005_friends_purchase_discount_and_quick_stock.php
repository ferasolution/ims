<?php

use App\Http\Controllers\CatalogController;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store: the category % they already set (e.g. BM.BC 35%) is a purchase discount,
 * so set the cost price of those items now; and switch on quick stock edit while they count stock.
 */
return new class extends Migration
{
    public function up(): void
    {
        $t = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $t) {
            return;
        }
        foreach (DB::table('categories')->where('tenant_id', $t->id)->where('discount_percent', '>', 0)->get(['id', 'discount_percent']) as $c) {
            CatalogController::applyPurchaseDiscount($c->id, (float) $c->discount_percent);
        }
        $settings = json_decode($t->settings ?? '{}', true) ?: [];
        $settings['stock_quick_edit'] = true;
        DB::table('tenants')->where('id', $t->id)->update(['settings' => json_encode($settings), 'updated_at' => now()]);
    }

    public function down(): void {}
};

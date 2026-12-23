<?php

use App\Services\Pharmacy\TransactionReset;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store go-live (client: "sirf inventory chorh kar baqi sab refresh"):
 * clear every practice entry (bills, returns, purchases, clinic visits, payments, cash/bank entries,
 * expenses, drawings, doctor payouts, practice customers and suppliers).
 * Products, categories, stock quantities, batches, users and settings are not touched.
 */
return new class extends Migration
{
    public function up(): void
    {
        $id = DB::table('tenants')->where('slug', 'friends-homoeo')->value('id');
        if ($id) {
            app(TransactionReset::class)->runKeepStock($id);
        }
    }

    public function down(): void {}
};

<?php

use App\Services\Pharmacy\TransactionReset;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Friends Homoeo Store: clear the test sale made after go-live, and set the bill's terms & conditions. */
return new class extends Migration
{
    public function up(): void
    {
        $t = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $t) {
            return;
        }
        app(TransactionReset::class)->run($t->id);

        $settings = json_decode($t->settings ?? '{}', true) ?: [];
        $settings['receipt_terms'] = implode("\n", [
            'Check cash and ensure quality & quantity before leaving.',
            'For order now contact 0337-4000094.',
            'Loose dispensing medicines and eye drops are not exchangeable.',
            'Medicine can be returned/replaced within 15 days (bill necessary).',
        ]);
        $settings['receipt_footer'] = 'A Century of Health & Goodness';
        DB::table('tenants')->where('id', $t->id)->update(['settings' => json_encode($settings), 'updated_at' => now()]);
    }

    public function down(): void {}
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store asked: the Meezan bank account is now Askari Bank 02960420000575,
 * and the JazzCash / Easypaisa account is called "Wallet payment". Names only; balances and history stay.
 */
return new class extends Migration
{
    public function up(): void
    {
        $tid = DB::table('tenants')->where('slug', 'friends-homoeo')->value('id');
        if (! $tid) {
            return;
        }
        DB::table('accounts')->where('tenant_id', $tid)->where('name', 'like', '%meezan%')
            ->update(['name' => 'Askari Bank 02960420000575', 'updated_at' => now()]);
        DB::table('accounts')->where('tenant_id', $tid)
            ->where(fn ($q) => $q->where('name', 'like', '%jazz%')->orWhere('name', 'like', '%easy%'))
            ->update(['name' => 'Wallet payment', 'updated_at' => now()]);
    }

    public function down(): void
    {
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Friends Homoeo Store owner: H/Dr. Taha Hussain. */
return new class extends Migration
{
    public function up(): void
    {
        $tenant = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $tenant) {
            return;
        }
        $name = 'H/Dr. Taha Hussain';
        $settings = json_decode($tenant->settings ?? '{}', true) ?: [];
        $settings['shop_whatsapp'] = '0337-4000094';

        DB::table('tenants')->where('id', $tenant->id)->update(['email' => 'tahahussain830.th@gmail.com', 'settings' => json_encode($settings), 'updated_at' => now()]);
        DB::table('users')->where('tenant_id', $tenant->id)->where('email', 'admin@friendshomoeo.com')->update(['name' => $name, 'phone' => '0337-4000094', 'updated_at' => now()]);
        DB::table('partners')->where('tenant_id', $tenant->id)->where('role', 'owner')->update(['name' => $name, 'phone' => '0337-4000094', 'updated_at' => now()]);
        DB::table('account_entries')->where('tenant_id', $tenant->id)->where('note', 'Drawing: Abdul Basit')->update(['note' => 'Drawing: '.$name]);
    }

    public function down(): void {}
};

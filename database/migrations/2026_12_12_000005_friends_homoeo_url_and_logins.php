<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/** Store URL and staff logins follow the client's name: /friends-homoeo and @friendshomoeo.com. */
return new class extends Migration
{
    public function up(): void
    {
        $tenant = DB::table('tenants')->where('slug', 'shifa-homoeo')->first();
        if (! $tenant || DB::table('tenants')->where('slug', 'friends-homoeo')->exists()) {
            return;
        }
        DB::table('tenants')->where('id', $tenant->id)->update(['slug' => 'friends-homoeo', 'updated_at' => now()]);
        $hash = Hash::make('Friends@4271');
        foreach (DB::table('users')->where('tenant_id', $tenant->id)->where('email', 'like', '%@shifahomoeo.com')->get(['id', 'email']) as $u) {
            $email = str_replace('@shifahomoeo.com', '@friendshomoeo.com', $u->email);
            if (! DB::table('users')->where('email', $email)->exists()) {
                DB::table('users')->where('id', $u->id)->update(['email' => $email, 'password' => $hash, 'updated_at' => now()]);
            }
        }
    }

    public function down(): void {}
};

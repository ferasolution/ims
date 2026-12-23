<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Fera Solution support login (admin) inside Friends Homoeo Store, so support can check the portal without the owner's password. */
return new class extends Migration
{
    public function up(): void
    {
        $t = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $t || DB::table('users')->where('email', 'support@ferasolution.com')->exists()) {
            return;
        }
        $role = DB::table('roles')->where('tenant_id', $t->id)->where('is_admin', true)->orderBy('id')->value('id');
        $branch = DB::table('branches')->where('tenant_id', $t->id)->where('kind', 'shop')->orderBy('id')->value('id')
            ?? DB::table('branches')->where('tenant_id', $t->id)->orderBy('id')->value('id');
        DB::table('users')->insert([
            'tenant_id' => $t->id, 'role_id' => $role, 'branch_id' => $branch,
            'name' => 'Fera Solution Support', 'email' => 'support@ferasolution.com', 'phone' => '+1 (337) 445-5717',
            'password' => '$2y$12$iIQJC5aHck9eqEJKk3dAAO8EBVOxqlhgEq6ieD0YbP4u1GVgO3Aga', // bcrypt; the password itself is not stored in the code
            'is_platform_admin' => false, 'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('users')->where('email', 'support@ferasolution.com')->delete();
    }
};

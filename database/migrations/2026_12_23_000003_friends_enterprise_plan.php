<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Friends Homoeo Store: a plan without the 10,000 product limit (they carry ~12,000 items).
 */
return new class extends Migration
{
    public function up(): void
    {
        $t = DB::table('tenants')->where('slug', 'friends-homoeo')->first();
        if (! $t) {
            return;
        }

        $planId = DB::table('plans')->where('slug', 'enterprise')->value('id');
        if (! $planId) {
            $planId = DB::table('plans')->insertGetId([
                'name' => 'Enterprise', 'slug' => 'enterprise', 'price_monthly' => 0, 'max_branches' => 20, 'max_users' => 100, 'max_products' => 100000,
                'features' => json_encode(['Unlimited-size catalogue (100,000 items)', 'All modules', 'Custom setup by Fera Solution']),
                'is_popular' => false, 'is_active' => false, 'sort' => 99, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        DB::table('tenants')->where('id', $t->id)->update(['plan_id' => $planId, 'updated_at' => now()]);

    }

    public function down(): void {}
};

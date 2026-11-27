<?php

namespace Database\Seeders;

use App\Models\Plan;
use Illuminate\Database\Seeder;

class PlatformSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'name' => 'Starter', 'slug' => 'starter', 'price_monthly' => 29, 'max_branches' => 1, 'max_users' => 3, 'max_products' => 1000, 'sort' => 1,
                'features' => ['1 store location', '3 staff accounts', 'POS with barcode scanning', 'Purchases & invoices', 'Standard reports', 'Email support'],
            ],
            [
                'name' => 'Business', 'slug' => 'business', 'price_monthly' => 79, 'max_branches' => 3, 'max_users' => 15, 'max_products' => 10000, 'sort' => 2, 'is_popular' => true,
                'features' => ['Up to 3 locations', '15 staff accounts', 'Stock transfers between branches', 'Custom roles & permissions', 'Profit & loss reports', 'Priority support'],
            ],
            [
                'name' => 'Enterprise', 'slug' => 'enterprise', 'price_monthly' => 199, 'max_branches' => 25, 'max_users' => 100, 'max_products' => 100000, 'sort' => 3,
                'features' => ['Up to 25 locations', '100 staff accounts', 'Unlimited-scale catalog', 'Advanced analytics', 'Dedicated account manager', 'Onboarding & data import'],
            ],
        ];

        foreach ($plans as $plan) {
            Plan::updateOrCreate(['slug' => $plan['slug']], $plan + ['is_active' => true, 'is_popular' => $plan['is_popular'] ?? false]);
        }
    }
}

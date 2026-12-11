<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Plan;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Creates a ready-to-use business: tenant, main branch, default roles, units and an admin user.
 */
class TenantProvisioner
{
    public const MANAGER_PERMISSIONS = [
        'dashboard.view', 'pos.view',
        'products.view', 'products.create', 'products.edit',
        'stock.view',
        'purchases.view', 'purchases.create', 'purchases.edit',
        'sales.view', 'sales.create', 'sales.edit',
        'returns.view', 'returns.create',
        'transfers.view', 'transfers.create',
        'adjustments.view', 'adjustments.create',
        'suppliers.view', 'suppliers.create', 'suppliers.edit',
        'customers.view', 'customers.create', 'customers.edit',
        'reports.view', 'users.view',
    ];

    public const STAFF_PERMISSIONS = [
        'dashboard.view', 'pos.view', 'products.view', 'stock.view',
        'sales.view', 'sales.create', 'returns.view',
        'customers.view', 'customers.create',
    ];

    public const JW_MANAGER_PERMISSIONS = [
        'dashboard.view', 'pos.view', 'products.view', 'products.create', 'products.edit',
        'sales.view', 'sales.create', 'sales.edit', 'customers.view', 'customers.create', 'customers.edit',
        'suppliers.view', 'suppliers.create', 'suppliers.edit', 'rates.view', 'oldgold.view', 'oldgold.create',
        'pricing.edit', 'costs.view', 'users.view',
    ];

    public const JW_CASHIER_PERMISSIONS = [
        'dashboard.view', 'pos.view', 'products.view', 'sales.view', 'sales.create', 'sales.edit',
        'customers.view', 'customers.create', 'rates.view', 'oldgold.view', 'oldgold.create',
    ];

    public const JW_INVENTORY_PERMISSIONS = [
        'dashboard.view', 'products.view', 'products.create', 'products.edit', 'suppliers.view', 'suppliers.create', 'rates.view', 'costs.view',
    ];

    public const JW_CATEGORIES = ['Rings', 'Gold Chains', 'Necklaces', 'Bangles', 'Bracelets', 'Earrings', 'Pendants', 'Lockets', 'Nose Pins', 'Jewellery Sets', 'Anklets', "Children's Jewellery", 'Custom Made', 'Other'];

    /**
     * @return array{tenant: Tenant, admin: User, branch: Branch, roles: array<string, Role>}
     */
    public function provision(array $business, array $admin, ?Plan $plan = null, string $status = 'trial', string $type = 'retail'): array
    {
        if ($type === 'jewellery') {
            return $this->provisionJewellery($business, $admin, $plan, $status);
        }
        if ($type === 'pharmacy') {
            return $this->provisionPharmacy($business, $admin, $plan, $status);
        }

        return DB::transaction(function () use ($business, $admin, $plan, $status) {
            $tenant = Tenant::create([
                'name' => $business['name'],
                'slug' => $business['slug'],
                'email' => $business['email'] ?? $admin['email'],
                'phone' => $business['phone'] ?? null,
                'address' => $business['address'] ?? null,
                'plan_id' => $plan?->id,
                'status' => $status,
                'trial_ends_at' => $status === 'trial' ? now()->addDays(14) : null,
                'settings' => Tenant::DEFAULT_SETTINGS,
            ]);

            $branch = Branch::create([
                'tenant_id' => $tenant->id,
                'name' => $business['branch_name'] ?? 'Main Store',
                'code' => 'MAIN',
                'phone' => $business['phone'] ?? null,
                'address' => $business['address'] ?? null,
            ]);

            $roles = [
                'admin' => Role::create([
                    'tenant_id' => $tenant->id, 'name' => 'Admin', 'is_admin' => true, 'all_branches' => true,
                    'description' => 'Full access to every module and branch', 'permissions' => [],
                ]),
                'manager' => Role::create([
                    'tenant_id' => $tenant->id, 'name' => 'Manager', 'all_branches' => false,
                    'description' => 'Runs their own branch: stock, purchases, sales and reports',
                    'permissions' => self::MANAGER_PERMISSIONS,
                ]),
                'staff' => Role::create([
                    'tenant_id' => $tenant->id, 'name' => 'Staff', 'all_branches' => false,
                    'description' => 'Cashier: POS, sales and stock lookup',
                    'permissions' => self::STAFF_PERMISSIONS,
                ]),
            ];

            foreach ([['Piece', 'pc'], ['Box', 'box'], ['Pack', 'pk'], ['Kilogram', 'kg'], ['Liter', 'L'], ['Dozen', 'dz']] as [$name, $short]) {
                Unit::create(['tenant_id' => $tenant->id, 'name' => $name, 'short_name' => $short]);
            }
            Category::create(['tenant_id' => $tenant->id, 'name' => 'General']);

            $user = User::create([
                'tenant_id' => $tenant->id,
                'role_id' => $roles['admin']->id,
                'branch_id' => $branch->id,
                'name' => $admin['name'],
                'email' => strtolower($admin['email']),
                'phone' => $admin['phone'] ?? null,
                'password' => $admin['password'],
                'is_active' => true,
            ]);

            return ['tenant' => $tenant, 'admin' => $user, 'branch' => $branch, 'roles' => $roles];
        });
    }

    protected function provisionJewellery(array $business, array $admin, ?Plan $plan, string $status): array
    {
        return DB::transaction(function () use ($business, $admin, $plan, $status) {
            $tenant = Tenant::create([
                'name' => $business['name'],
                'slug' => $business['slug'],
                'business_type' => 'jewellery',
                'email' => $business['email'] ?? $admin['email'],
                'phone' => $business['phone'] ?? null,
                'address' => $business['address'] ?? null,
                'plan_id' => $plan?->id,
                'status' => $status,
                'trial_ends_at' => $status === 'trial' ? now()->addDays(14) : null,
                'settings' => Tenant::JEWELLERY_DEFAULTS,
            ]);

            $branch = Branch::create([
                'tenant_id' => $tenant->id, 'name' => $business['branch_name'] ?? 'Main Shop', 'code' => 'MAIN',
                'phone' => $business['phone'] ?? null, 'address' => $business['address'] ?? null,
            ]);

            $mk = fn ($name, $desc, $perms, $admin = false) => Role::create([
                'tenant_id' => $tenant->id, 'name' => $name, 'description' => $desc,
                'is_admin' => $admin, 'all_branches' => $admin, 'permissions' => $perms,
            ]);
            $roles = [
                'admin' => $mk('Owner', 'Full access: rates, users, pricing, costs and reports', [], true),
                'manager' => $mk('Manager', 'Sales, inventory, customers, suppliers and approvals', self::JW_MANAGER_PERMISSIONS),
                'staff' => $mk('Cashier', 'Billing, payments, old gold and printing invoices', self::JW_CASHIER_PERMISSIONS),
                'inventory' => $mk('Inventory Staff', 'Adds pieces, photos, weights and composition', self::JW_INVENTORY_PERMISSIONS),
            ];

            foreach (self::JW_CATEGORIES as $c) {
                Category::create(['tenant_id' => $tenant->id, 'name' => $c]);
            }

            $user = User::create([
                'tenant_id' => $tenant->id, 'role_id' => $roles['admin']->id, 'branch_id' => $branch->id,
                'name' => $admin['name'], 'email' => strtolower($admin['email']), 'phone' => $admin['phone'] ?? null,
                'password' => $admin['password'], 'is_active' => true,
            ]);

            return ['tenant' => $tenant, 'admin' => $user, 'branch' => $branch, 'roles' => $roles];
        });
    }

    public const PH_MANAGER_PERMISSIONS = [
        'dashboard.view', 'pos.view', 'products.view', 'products.create', 'products.edit', 'stock.view',
        'purchases.view', 'purchases.create', 'purchases.edit', 'sales.view', 'sales.create', 'sales.edit',
        'returns.view', 'returns.create', 'transfers.view', 'transfers.create', 'adjustments.view', 'adjustments.create',
        'suppliers.view', 'suppliers.create', 'suppliers.edit', 'customers.view', 'customers.create', 'customers.edit',
        'reports.view', 'clinic.view', 'clinic.create', 'accounts.view', 'expenses.view', 'expenses.create', 'activity.view', 'users.view',
    ];

    public const PH_CASHIER_PERMISSIONS = [
        'dashboard.view', 'pos.view', 'products.view', 'stock.view', 'sales.view', 'sales.create', 'returns.view',
        'customers.view', 'customers.create',
    ];

    public const PH_DOCTOR_PERMISSIONS = [
        'dashboard.view', 'clinic.view', 'clinic.create', 'products.view', 'stock.view', 'customers.view', 'customers.create',
    ];

    public const PH_DISPENSER_PERMISSIONS = [
        'dashboard.view', 'clinic.view', 'clinic.create', 'products.view', 'stock.view', 'transfers.view', 'customers.view', 'customers.create',
    ];

    public const PH_CATEGORIES = ['Dilutions', 'Mother Tinctures (Q)', 'Biochemic Tablets', 'Bio Combinations', 'Patent Medicines', 'Drops & Syrups', 'Ointments & Creams', 'Globules & Blank Pills', 'Trituration Tablets', 'Bach Flower', 'Cosmetics & Oils', 'Other'];

    protected function provisionPharmacy(array $business, array $admin, ?Plan $plan, string $status): array
    {
        return DB::transaction(function () use ($business, $admin, $plan, $status) {
            $tenant = Tenant::create([
                'name' => $business['name'], 'slug' => $business['slug'], 'business_type' => 'pharmacy',
                'email' => $business['email'] ?? $admin['email'], 'phone' => $business['phone'] ?? null, 'address' => $business['address'] ?? null,
                'plan_id' => $plan?->id, 'status' => $status, 'trial_ends_at' => $status === 'trial' ? now()->addDays(14) : null,
                'settings' => Tenant::PHARMACY_DEFAULTS,
            ]);

            $shop = Branch::create(['tenant_id' => $tenant->id, 'name' => $business['branch_name'] ?? 'Medicine Shop', 'code' => 'SHOP', 'kind' => 'shop', 'phone' => $business['phone'] ?? null, 'address' => $business['address'] ?? null]);
            $clinic = Branch::create(['tenant_id' => $tenant->id, 'name' => $business['clinic_name'] ?? 'Clinic / Dispensary', 'code' => 'CLINIC', 'kind' => 'clinic', 'phone' => $business['phone'] ?? null, 'address' => $business['address'] ?? null]);

            $mk = fn ($name, $desc, $perms, $admin = false, $all = false) => Role::create([
                'tenant_id' => $tenant->id, 'name' => $name, 'description' => $desc, 'is_admin' => $admin, 'all_branches' => $admin || $all, 'permissions' => $perms,
            ]);
            $roles = [
                'admin' => $mk('Owner', 'Full access to shop, clinic, accounts and reports', [], true),
                'manager' => $mk('Manager', 'Runs the shop and clinic, purchases, stock and reports', self::PH_MANAGER_PERMISSIONS, false, true),
                'staff' => $mk('Cashier', 'Shop counter billing and customers', self::PH_CASHIER_PERMISSIONS),
                'doctor' => $mk('Doctor', 'Sees patients, writes prescriptions and fee slips', self::PH_DOCTOR_PERMISSIONS),
                'dispenser' => $mk('Dispenser', 'Clinic counter: loose medicine and fee slips', self::PH_DISPENSER_PERMISSIONS),
            ];

            foreach (self::PH_CATEGORIES as $c) {
                Category::create(['tenant_id' => $tenant->id, 'name' => $c]);
            }
            foreach ([['Bottle', 'btl'], ['Piece', 'pc'], ['Pack', 'pk'], ['Box', 'box'], ['Tube', 'tube'], ['Milliliter', 'ml'], ['Tablet', 'tab'], ['Gram', 'g']] as [$n, $sn]) {
                Unit::create(['tenant_id' => $tenant->id, 'name' => $n, 'short_name' => $sn]);
            }
            foreach ([['Cash in Hand', 'cash', true], ['Bank Account', 'bank', true], ['JazzCash / Easypaisa', 'wallet', true]] as [$n, $t, $d]) {
                \App\Models\Account::create(['tenant_id' => $tenant->id, 'name' => $n, 'type' => $t, 'is_default' => $d, 'opening_balance' => 0]);
            }
            \App\Models\Partner::create(['tenant_id' => $tenant->id, 'name' => $admin['name'], 'role' => 'owner', 'share_percent' => 100]);

            $user = User::create([
                'tenant_id' => $tenant->id, 'role_id' => $roles['admin']->id, 'branch_id' => $shop->id,
                'name' => $admin['name'], 'email' => strtolower($admin['email']), 'phone' => $admin['phone'] ?? null,
                'password' => $admin['password'], 'is_active' => true,
            ]);

            return ['tenant' => $tenant, 'admin' => $user, 'branch' => $shop, 'clinic' => $clinic, 'roles' => $roles];
        });
    }
}

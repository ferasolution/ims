<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'permissions' => 'array',
        'is_admin' => 'boolean',
        'all_branches' => 'boolean',
    ];

    /** Module => allowed actions. Drives the role permission matrix. */
    public const MODULES = [
        'dashboard' => ['label' => 'Dashboard', 'actions' => ['view']],
        'pos' => ['label' => 'POS / Sales Counter', 'actions' => ['view']],
        'products' => ['label' => 'Products & Catalog', 'actions' => ['view', 'create', 'edit', 'delete']],
        'stock' => ['label' => 'Stock & Movements', 'actions' => ['view']],
        'purchases' => ['label' => 'Purchases', 'actions' => ['view', 'create', 'edit', 'delete']],
        'sales' => ['label' => 'Sales & Invoices', 'actions' => ['view', 'create', 'edit', 'delete']],
        'returns' => ['label' => 'Sale Returns', 'actions' => ['view', 'create']],
        'transfers' => ['label' => 'Stock Transfers', 'actions' => ['view', 'create']],
        'adjustments' => ['label' => 'Stock Adjustments', 'actions' => ['view', 'create']],
        'suppliers' => ['label' => 'Suppliers', 'actions' => ['view', 'create', 'edit', 'delete']],
        'customers' => ['label' => 'Customers', 'actions' => ['view', 'create', 'edit', 'delete']],
        'reports' => ['label' => 'Reports', 'actions' => ['view']],
        'users' => ['label' => 'Users', 'actions' => ['view', 'create', 'edit', 'delete']],
        'roles' => ['label' => 'Roles & Permissions', 'actions' => ['view', 'create', 'edit', 'delete']],
        'branches' => ['label' => 'Branches', 'actions' => ['view', 'create', 'edit', 'delete']],
        'settings' => ['label' => 'Settings', 'actions' => ['view', 'edit']],
        // Jewellery mode
        'rates' => ['label' => 'Gold & Silver Rates', 'actions' => ['view', 'edit']],
        'oldgold' => ['label' => 'Old Gold & Exchange', 'actions' => ['view', 'create']],
        'pricing' => ['label' => 'Price Override & Discounts', 'actions' => ['edit']],
        'costs' => ['label' => 'See Purchase Costs', 'actions' => ['view']],
        // Pharmacy & clinic mode
        'clinic' => ['label' => 'Clinic Desk & Fee Slips', 'actions' => ['view', 'create', 'edit']],
        'accounts' => ['label' => 'Cash & Bank Accounts', 'actions' => ['view', 'create']],
        'expenses' => ['label' => 'Expenses', 'actions' => ['view', 'create', 'delete']],
        'activity' => ['label' => 'Activity Log', 'actions' => ['view']],
    ];

    public const PHARMACY_ONLY = ['clinic', 'accounts', 'expenses', 'activity'];

    public const JEWELLERY_ONLY = ['rates', 'oldgold', 'pricing', 'costs'];

    /** Retail modules not used by jewellery stores (phase 1). */
    public const RETAIL_ONLY = ['stock', 'purchases', 'returns', 'transfers', 'adjustments', 'reports'];

    public static function modulesFor(?string $businessType): array
    {
        $hide = match ($businessType) {
            'jewellery' => array_merge(self::RETAIL_ONLY, self::PHARMACY_ONLY),
            'pharmacy' => self::JEWELLERY_ONLY,
            default => array_merge(self::JEWELLERY_ONLY, self::PHARMACY_ONLY),
        };

        return array_diff_key(self::MODULES, array_flip($hide));
    }

    public static function allPermissions(): array
    {
        $all = [];
        foreach (self::MODULES as $module => $def) {
            foreach ($def['actions'] as $action) {
                $all[] = "{$module}.{$action}";
            }
        }

        return $all;
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function grants(string $permission): bool
    {
        return $this->is_admin || in_array($permission, $this->permissions ?? [], true);
    }
}

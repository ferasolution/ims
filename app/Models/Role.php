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
    ];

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

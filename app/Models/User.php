<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use Notifiable;

    protected $guarded = [];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_platform_admin' => 'boolean',
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class)->withoutGlobalScopes();
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class)->withoutGlobalScopes();
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->is_platform_admin && ! $this->tenant_id) {
            return true;
        }

        return (bool) $this->role?->grants($permission);
    }

    public function permissionList(): array
    {
        if (! $this->role) {
            return [];
        }

        return $this->role->is_admin ? Role::allPermissions() : ($this->role->permissions ?? []);
    }

    /** Shop owner (admin role): the only one who may undo or correct posted entries. */
    public function isOwner(): bool
    {
        return (bool) $this->role?->is_admin;
    }

    public function canAccessAllBranches(): bool
    {
        return (bool) ($this->role?->is_admin || $this->role?->all_branches);
    }

    public function homeUrl(): string
    {
        if ($this->is_platform_admin && ! $this->tenant_id) {
            return '/platform';
        }

        $slug = $this->tenant?->slug;

        return $slug ? "/{$slug}/dashboard" : '/';
    }
}

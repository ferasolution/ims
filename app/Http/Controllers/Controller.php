<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Tenant;
use App\Support\Tenancy;

abstract class Controller
{
    protected function tenant(): ?Tenant
    {
        return app(Tenancy::class)->tenant();
    }

    protected function branch(): ?Branch
    {
        return app(Tenancy::class)->branch();
    }

    protected function branchId(): ?int
    {
        return app(Tenancy::class)->branchId();
    }

    /** Branch filter for reports/lists: "all" only for users who can see every branch. */
    protected function branchFilter(?string $requested): ?int
    {
        if ($requested === 'all' && auth()->user()->canAccessAllBranches()) {
            return null;
        }
        if ($requested && is_numeric($requested) && auth()->user()->canAccessAllBranches()) {
            return (int) $requested;
        }

        return $this->branchId();
    }

    protected function setting(string $key, $default = null)
    {
        return $this->tenant()?->setting($key, $default);
    }
}

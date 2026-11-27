<?php

namespace App\Support;

use App\Models\Branch;
use App\Models\Tenant;

/**
 * Holds the tenant (business) and branch for the current request.
 */
class Tenancy
{
    protected ?Tenant $tenant = null;

    protected ?Branch $branch = null;

    public function set(?Tenant $tenant): void
    {
        $this->tenant = $tenant;
    }

    public function tenant(): ?Tenant
    {
        return $this->tenant;
    }

    public function id(): ?int
    {
        return $this->tenant?->id;
    }

    public function setBranch(?Branch $branch): void
    {
        $this->branch = $branch;
    }

    public function branch(): ?Branch
    {
        return $this->branch;
    }

    public function branchId(): ?int
    {
        return $this->branch?->id;
    }
}

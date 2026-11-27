<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Tenant extends Model
{
    protected $guarded = [];

    protected $casts = [
        'settings' => 'array',
        'trial_ends_at' => 'datetime',
    ];

    public const DEFAULT_SETTINGS = [
        'currency' => 'USD',
        'currency_symbol' => '$',
        'default_tax_rate' => 8.875,
        'invoice_prefix' => 'INV',
        'purchase_prefix' => 'PO',
        'receipt_footer' => 'Thank you for shopping with us!',
        'low_stock_alerts' => true,
    ];

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function setting(string $key, $default = null)
    {
        return ($this->settings ?? [])[$key] ?? self::DEFAULT_SETTINGS[$key] ?? $default;
    }

    public function allSettings(): array
    {
        return array_merge(self::DEFAULT_SETTINGS, $this->settings ?? []);
    }

    public function isUsable(): bool
    {
        if ($this->status === 'suspended') {
            return false;
        }

        return true;
    }

    public function trialDaysLeft(): ?int
    {
        if ($this->status !== 'trial' || ! $this->trial_ends_at) {
            return null;
        }

        return max(0, (int) now()->diffInDays($this->trial_ends_at, false));
    }
}

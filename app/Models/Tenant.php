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

    public const JEWELLERY_DEFAULTS = [
        'currency' => 'PKR',
        'currency_symbol' => 'Rs',
        'currency_decimals' => 0,
        'timezone' => 'Asia/Karachi',
        'date_format' => 'd M Y',
        'default_tax_rate' => 0,
        'invoice_prefix' => 'GJ',
        'item_prefix' => 'JW',
        'tola_g' => '11.6638',
        'masha_g' => '0.9720',
        'ratti_g' => '0.1215',
        'point_g' => '0.01215',
        'weight_decimals' => 3,
        'default_weight_unit' => 'g',
        'pricing_method' => 'fine',
        'default_making_type' => 'per_gram',
        'default_making_value' => 1500,
        'default_wastage_type' => 'percent',
        'default_wastage_value' => 0,
        'old_gold_deduction_percent' => 2,
        'invoice_terms' => 'Gold rate as on invoice date. Exchange on gold weight only, making and stone charges are non-refundable. Please keep this invoice for returns or exchange.',
        'receipt_footer' => 'Thank you for your trust. JazakAllah!',
        'low_stock_alerts' => false,
    ];

    public function isJewellery(): bool
    {
        return $this->business_type === 'jewellery';
    }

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
        return $this->allSettings()[$key] ?? $default;
    }

    public function allSettings(): array
    {
        $base = $this->isJewellery() ? array_merge(self::DEFAULT_SETTINGS, self::JEWELLERY_DEFAULTS) : self::DEFAULT_SETTINGS;

        return array_merge($base, $this->settings ?? []);
    }

    public function moneyScale(): int
    {
        return (int) $this->setting('currency_decimals', 2);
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

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JwItem extends Model
{
    use BelongsToTenant;

    protected $table = 'jw_items';

    protected $guarded = [];

    protected $casts = [
        'entry_date' => 'date:Y-m-d',
        'photos' => 'array',
        'entered_weights' => 'array',
        'warnings' => 'array',
        'gross_weight' => 'decimal:6', 'stone_weight' => 'decimal:6', 'nonmetal_weight' => 'decimal:6', 'net_metal_weight' => 'decimal:6',
        'gold_alloy_weight' => 'decimal:6', 'silver_weight' => 'decimal:6', 'copper_weight' => 'decimal:6', 'other_metal_weight' => 'decimal:6',
        'solder_weight' => 'decimal:6', 'fine_gold_weight' => 'decimal:6',
        'gold_purity' => 'decimal:4', 'verified_purity' => 'decimal:4', 'solder_purity' => 'decimal:4', 'calculated_purity' => 'decimal:4',
        'making_value' => 'decimal:2', 'wastage_value' => 'decimal:4', 'stone_charges' => 'decimal:2', 'other_charges' => 'decimal:2', 'purchase_cost' => 'decimal:2',
    ];

    protected $appends = ['photo_urls'];

    public const STATUSES = ['available' => 'Available', 'reserved' => 'Reserved', 'repair' => 'Under Repair', 'returned' => 'Returned', 'sold' => 'Sold'];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function getPhotoUrlsAttribute(): array
    {
        return array_map(fn ($p) => '/uploads/'.ltrim($p, '/'), $this->photos ?? []);
    }

    /** Fields used by GoldCalc. */
    public function calcInput(): array
    {
        return $this->only([
            'gross_weight', 'stone_weight', 'nonmetal_weight', 'gold_alloy_weight', 'gold_purity', 'verified_purity', 'karat',
            'silver_weight', 'copper_weight', 'other_metal_weight', 'solder_weight', 'solder_purity',
            'making_type', 'making_value', 'wastage_type', 'wastage_value', 'stone_charges', 'other_charges',
        ]);
    }

    public function scopeSearch($q, ?string $term)
    {
        if (! $term) {
            return $q;
        }

        return $q->where(fn ($w) => $w->where('item_code', 'like', "%{$term}%")->orWhere('name', 'like', "%{$term}%")
            ->orWhere('barcode', $term)->orWhere('design_no', 'like', "%{$term}%"));
    }
}

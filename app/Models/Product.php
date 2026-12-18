<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'cost_price' => 'float',
        'price' => 'float',
        'tax_rate' => 'float',
        'alert_quantity' => 'float',
        'is_active' => 'boolean',
        'pack_size' => 'float',
        'loose_price' => 'float',
        'allow_loose' => 'boolean',
        'reorder_quantity' => 'float',
    ];

    protected $appends = ['image_url'];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class);
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(ProductBatch::class);
    }

    public function stocks(): HasMany
    {
        return $this->hasMany(Stock::class);
    }

    public function getImageUrlAttribute(): ?string
    {
        return $this->image ? '/uploads/'.ltrim($this->image, '/') : null;
    }

    public function scopeSearch($query, ?string $term)
    {
        if (! $term) {
            return $query;
        }

        return $query->where(function ($q) use ($term) {
            $q->where('products.name', 'like', "%{$term}%")
                ->orWhere('products.sku', 'like', "%{$term}%")
                ->orWhere('products.potency', 'like', "%{$term}%")
                ->orWhere('products.barcode', 'like', "%{$term}%");
        });
    }
}

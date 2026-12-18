<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleItem extends Model
{
    protected $guarded = [];

    protected $casts = [
        'quantity' => 'float', 'returned_quantity' => 'float', 'unit_price' => 'float', 'cost_price' => 'float',
        'tax_rate' => 'float', 'tax_amount' => 'float', 'subtotal' => 'float', 'loose_qty' => 'float', 'batch_info' => 'array', 'discount_percent' => 'float', 'discount_amount' => 'float',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }
}

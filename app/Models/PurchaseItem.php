<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseItem extends Model
{
    protected $guarded = [];

    protected $casts = ['quantity' => 'float', 'unit_cost' => 'float', 'tax_rate' => 'float', 'tax_amount' => 'float', 'subtotal' => 'float'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}

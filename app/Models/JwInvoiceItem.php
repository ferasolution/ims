<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JwInvoiceItem extends Model
{
    protected $table = 'jw_invoice_items';

    protected $guarded = [];

    protected $casts = ['breakdown' => 'array', 'price_overridden' => 'boolean'];

    public function item(): BelongsTo
    {
        return $this->belongsTo(JwItem::class, 'jw_item_id');
    }
}

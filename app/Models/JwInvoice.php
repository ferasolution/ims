<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class JwInvoice extends Model
{
    use BelongsToTenant;

    protected $table = 'jw_invoices';

    protected $guarded = [];

    protected $casts = ['invoice_date' => 'datetime', 'rate_snapshot' => 'array'];

    public function items(): HasMany
    {
        return $this->hasMany(JwInvoiceItem::class);
    }

    public function oldGold(): HasMany
    {
        return $this->hasMany(OldGold::class);
    }

    public function payments(): MorphMany
    {
        return $this->morphMany(Payment::class, 'payable');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

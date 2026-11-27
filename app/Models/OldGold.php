<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OldGold extends Model
{
    use BelongsToTenant;

    protected $table = 'old_gold';

    protected $guarded = [];

    protected $casts = ['received_at' => 'datetime', 'rate_snapshot' => 'array', 'entered_weights' => 'array'];

    protected $appends = ['photo_url'];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(JwInvoice::class, 'jw_invoice_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function getPhotoUrlAttribute(): ?string
    {
        return $this->photo ? '/uploads/'.$this->photo : null;
    }
}

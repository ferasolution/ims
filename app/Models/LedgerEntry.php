<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LedgerEntry extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['entry_date' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Positive = customer owes the shop, negative = shop owes the customer (credit). */
    public static function balance(string $type, int $partyId): string
    {
        $row = static::where('party_type', $type)->where('party_id', $partyId)
            ->selectRaw('COALESCE(SUM(debit),0) as d, COALESCE(SUM(credit),0) as c')->first();

        return (string) \Brick\Math\BigDecimal::of((string) $row->d)->minus((string) $row->c);
    }
}

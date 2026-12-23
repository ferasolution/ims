<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class Supplier extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['is_local' => 'boolean', 'opening_balance' => 'float'];

    /** Net amount we owe the supplier: opening balance + purchases - payments. */
    public static function ledgerBalance(int $id): float
    {
        $ids = \App\Models\Purchase::where('supplier_id', $id)->pluck('id');
        $billed = (float) \App\Models\Purchase::whereIn('id', $ids)->sum('grand_total');
        $paid = (float) \App\Models\Payment::where('payable_type', \App\Models\Purchase::class)->whereIn('payable_id', $ids)->sum('amount');
        $onAccount = (float) \App\Models\Payment::where('payable_type', static::class)->where('payable_id', $id)->sum('amount');

        return round((float) static::whereKey($id)->value('opening_balance') + $billed - $paid - $onAccount, 2);
    }
}

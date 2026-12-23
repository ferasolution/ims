<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class Customer extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['discount_percent' => 'float', 'opening_balance' => 'float'];

    /** Net amount the customer owes across the whole ledger: invoices minus payments and returns. 0 = clear. */
    public static function ledgerBalance(?int $id): ?float
    {
        if (! $id) {
            return null;
        }
        $saleIds = \App\Models\Sale::where('customer_id', $id)->pluck('id');
        $billed = (float) \App\Models\Sale::whereIn('id', $saleIds)->sum('grand_total');
        $paid = (float) \App\Models\Payment::where('payable_type', \App\Models\Sale::class)->whereIn('payable_id', $saleIds)->sum('amount');
        $returned = (float) \App\Models\SaleReturn::whereIn('sale_id', $saleIds)->sum('total');
        $opening = (float) static::whereKey($id)->value('opening_balance');
        $onAccount = (float) \App\Models\Payment::where('payable_type', static::class)->where('payable_id', $id)->sum('amount');

        return round($opening + $billed - $paid - $returned - $onAccount, 2);
    }
}

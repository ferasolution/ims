<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Expense extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['expense_date' => 'date:Y-m-d', 'amount' => 'float'];

    public const CATEGORIES = ['Rent', 'Salaries', 'Electricity', 'Gas & Water', 'Internet & Phone', 'Transport', 'Repairs', 'Marketing', 'Stationery', 'Tea & Refreshments', 'Bank Charges', 'Taxes & Fees', 'Other'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

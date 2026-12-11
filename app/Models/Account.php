<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Account extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['opening_balance' => 'float', 'is_default' => 'boolean', 'is_active' => 'boolean'];

    public function entries(): HasMany
    {
        return $this->hasMany(AccountEntry::class);
    }

    public function balance($until = null): float
    {
        $q = AccountEntry::where('account_id', $this->id);
        if ($until) {
            $q->where('entry_date', '<=', $until);
        }
        $row = $q->selectRaw('COALESCE(SUM(amount_in),0) as i, COALESCE(SUM(amount_out),0) as o')->first();

        return round($this->opening_balance + (float) $row->i - (float) $row->o, 2);
    }
}

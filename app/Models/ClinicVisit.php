<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClinicVisit extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'visit_date' => 'datetime',
        'fee' => 'float', 'medicine_total' => 'float', 'discount' => 'float', 'total' => 'float', 'paid_amount' => 'float',
        'doctor_percent' => 'float', 'doctor_share' => 'float', 'shop_share' => 'float', 'clinic_share' => 'float', 'medicine_cost' => 'float',
    ];

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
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

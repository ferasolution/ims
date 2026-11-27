<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MetalRate extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['effective_at' => 'datetime', 'karat_rates' => 'array'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function current(): ?self
    {
        return static::where('effective_at', '<=', now())->orderByDesc('effective_at')->orderByDesc('id')->first();
    }
}

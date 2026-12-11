<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class Partner extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['share_percent' => 'float', 'is_active' => 'boolean'];
}

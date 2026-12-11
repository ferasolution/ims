<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class WhatsAppAccount extends Model
{
    use BelongsToTenant;

    protected $table = 'whatsapp_accounts';

    protected $guarded = [];

    protected $hidden = ['access_token'];

    protected $casts = [
        'access_token' => 'encrypted',
        'coexistence' => 'boolean',
        'templates' => 'array',
        'connected_at' => 'datetime',
    ];
}

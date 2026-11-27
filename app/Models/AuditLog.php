<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditLog extends Model
{
    use BelongsToTenant;

    protected $guarded = [];

    protected $casts = ['data' => 'array'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function record(string $action, ?Model $subject = null, ?string $summary = null, array $data = []): void
    {
        $log = new static([
            'user_id' => auth()->id(),
            'action' => $action,
            'summary' => $summary,
            'data' => $data ?: null,
            'ip' => request()?->ip(),
        ]);
        if ($subject) {
            $log->subject()->associate($subject);
        }
        $log->save();
    }

    public function subject(): \Illuminate\Database\Eloquent\Relations\MorphTo
    {
        return $this->morphTo();
    }
}

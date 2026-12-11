<?php

namespace App\Observers;

use App\Models\AuditLog;
use App\Support\Tenancy;
use Illuminate\Database\Eloquent\Model;

/**
 * Records every create / update / delete of key records for pharmacy stores.
 * Logs can only be viewed, never edited or deleted from the app.
 */
class AuditObserver
{
    public static bool $muted = false;

    protected const HIDDEN = ['password', 'remember_token', 'updated_at', 'created_at'];

    protected function active(): bool
    {
        return ! self::$muted && app(Tenancy::class)->tenant()?->business_type === 'pharmacy';
    }

    protected function label(Model $m): string
    {
        $name = $m->getAttribute('name') ?? $m->getAttribute('reference') ?? $m->getAttribute('invoice_no') ?? $m->getAttribute('category') ?? ('#'.$m->getKey());

        return class_basename($m).' "'.$name.'"';
    }

    public function created(Model $m): void
    {
        if ($this->active()) {
            AuditLog::record(strtolower(class_basename($m)).'.created', $m, 'Created '.$this->label($m), ['after' => array_diff_key($m->getAttributes(), array_flip(self::HIDDEN))]);
        }
    }

    public function updated(Model $m): void
    {
        if (! $this->active()) {
            return;
        }
        $changes = array_diff_key($m->getChanges(), array_flip(self::HIDDEN));
        if (! $changes) {
            return;
        }
        $before = array_intersect_key($m->getOriginal(), $changes);
        AuditLog::record(strtolower(class_basename($m)).'.updated', $m, 'Changed '.$this->label($m).': '.implode(', ', array_keys($changes)), ['before' => $before, 'after' => $changes]);
    }

    public function deleted(Model $m): void
    {
        if ($this->active()) {
            AuditLog::record(strtolower(class_basename($m)).'.deleted', $m, 'Deleted '.$this->label($m), ['before' => array_diff_key($m->getAttributes(), array_flip(self::HIDDEN))]);
        }
    }
}

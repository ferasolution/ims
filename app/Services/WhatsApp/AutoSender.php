<?php

namespace App\Services\WhatsApp;

use App\Models\ClinicVisit;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\WhatsAppAccount;
use App\Support\Tenancy;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

/**
 * Sends WhatsApp messages after the response has gone to the browser, so billing never waits on Meta.
 * Follow-up reminders run once a day per store, on the first request after the chosen hour
 * (no cron needed on shared hosting; `php artisan whatsapp:reminders` does the same from a cron job).
 */
class AutoSender
{
    protected static array $connected = [];

    public static function connected(Tenant $tenant): bool
    {
        if (! array_key_exists($tenant->id, self::$connected)) {
            self::$connected[$tenant->id] = Schema::hasTable('whatsapp_accounts')
                && WhatsAppAccount::withoutGlobalScopes()->where('tenant_id', $tenant->id)->where('status', 'connected')->exists();
        }

        return self::$connected[$tenant->id];
    }

    protected static function later(Tenant $tenant, callable $fn): void
    {
        app()->terminating(function () use ($tenant, $fn) {
            $tenancy = app(Tenancy::class);
            $prev = $tenancy->tenant();
            $tenancy->set($tenant);
            try {
                $fn(app(WhatsAppService::class));
            } catch (\Throwable $e) {
                report($e);
            } finally {
                $tenancy->set($prev);
            }
        });
    }

    public static function sale(Sale $sale): void
    {
        $tenant = app(Tenancy::class)->tenant();
        if (! $tenant || ! $tenant->setting('wa_auto_invoice', false) || ! self::connected($tenant)) {
            return;
        }
        $sale->loadMissing('customer');
        if (! $sale->customer?->phone) {
            return;
        }
        self::later($tenant, fn (WhatsAppService $wa) => $wa->sendSale($sale));
    }

    public static function visit(ClinicVisit $visit): void
    {
        $tenant = app(Tenancy::class)->tenant();
        if (! $tenant || ! $tenant->setting('wa_auto_visit', true) || ! $visit->patient_phone || ! self::connected($tenant)) {
            return;
        }
        self::later($tenant, fn (WhatsAppService $wa) => $wa->sendVisit($visit));
    }

    public static function dailyReminders(Tenant $tenant): void
    {
        if (! $tenant->isPharmacy() || ! $tenant->setting('wa_auto_reminder', true)) {
            return;
        }
        $now = now($tenant->setting('timezone') ?: config('app.timezone'));
        if ($now->hour < (int) $tenant->setting('wa_reminder_hour', 10) || ! self::connected($tenant)) {
            return;
        }
        if (! Cache::add("wa-reminders:{$tenant->id}:{$now->toDateString()}", 1, now()->addDay())) {
            return; // already ran today
        }
        self::later($tenant, fn (WhatsAppService $wa) => $wa->sendDueReminders());
    }
}

<?php

use Illuminate\Support\Facades\Artisan;

Artisan::command('ims:about', function () {
    $this->info('Fera StockPro, inventory and POS SaaS by Fera Solution');
});

// Optional cron alternative to the automatic once-a-day run: * * * * * php artisan schedule:run
Artisan::command('whatsapp:reminders', function () {
    $total = 0;
    \App\Models\Tenant::where('business_type', 'pharmacy')->get()->each(function ($tenant) use (&$total) {
        app(\App\Support\Tenancy::class)->set($tenant);
        $now = now($tenant->setting('timezone') ?: config('app.timezone'));
        if ($now->hour < (int) $tenant->setting('wa_reminder_hour', 10)) {
            return;
        }
        if (\Illuminate\Support\Facades\Cache::add("wa-reminders:{$tenant->id}:{$now->toDateString()}", 1, now()->addDay())) {
            $total += app(\App\Services\WhatsApp\WhatsAppService::class)->sendDueReminders();
        }
    });
    app(\App\Support\Tenancy::class)->set(null);
    $this->info("Reminders sent: {$total}");
})->purpose('Send due clinic follow-up reminders on WhatsApp');

\Illuminate\Support\Facades\Schedule::command('whatsapp:reminders')->hourly();

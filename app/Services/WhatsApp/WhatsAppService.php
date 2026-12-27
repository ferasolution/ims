<?php

namespace App\Services\WhatsApp;

use App\Models\ClinicVisit;
use App\Models\PlatformSetting;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppMessage;
use App\Support\Tenancy;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * WhatsApp Cloud API (Meta). Each store links its own number through Embedded Signup
 * (Facebook login inside the portal); messages then go out from the store's own number.
 */
class WhatsAppService
{
    /** Utility templates submitted to Meta for approval. Placeholders are filled in order. */
    public const TEMPLATES = [
        'invoice' => [
            'name' => 'fera_bill_receipt',
            'body' => 'Dear {{1}}, thank you for shopping at {{2}}. Your bill {{3}} is ready. Items: {{4}}. Total: {{5}}. Paid: {{6}}. Balance: {{7}}.',
            'example' => ['Ali Khan', 'Shifa Homoeo Pharmacy', 'SH-000123', 'Arnica 30 x1, Five Phos x1', 'Rs 850', 'Rs 850', 'Rs 0'],
        ],
        'visit' => [
            'name' => 'fera_visit_summary',
            'body' => 'Dear {{1}}, here is your visit summary from {{2}}. Doctor: {{3}}. Medicines given: {{4}}. How to take: {{5}}. Medicines for later: {{6}}. Next check-up: {{7}}. Bill total: {{8}}.',
            'example' => ['Sara Ahmed', 'Shifa Homoeo Clinic', 'Dr. Ahmed Raza', 'Bryonia 30 10ml', '4 drops 3 times a day', 'Calc Phos 6X after 10 days', '20 Dec 2026', 'Rs 900'],
        ],
        'reminder' => [
            'name' => 'fera_checkup_reminder',
            'body' => 'Dear {{1}}, this is a reminder from {{2}}. Your next check-up with {{3}} is on {{4}}. Please bring your previous slip. Thank you.',
            'example' => ['Sara Ahmed', 'Shifa Homoeo Clinic', 'Dr. Ahmed Raza', 'Sat, 20 Dec 2026'],
        ],
    ];

    public static function platformReady(): bool
    {
        return (bool) (PlatformSetting::get('meta_app_id') && PlatformSetting::get('meta_app_secret') && PlatformSetting::get('meta_config_id'));
    }

    public static function version(): string
    {
        return PlatformSetting::get('meta_graph_version') ?: 'v27.0';
    }

    protected function url(string $path): string
    {
        return 'https://graph.facebook.com/'.self::version().'/'.ltrim($path, '/');
    }

    protected function graph(string $method, string $path, array $params = [], ?string $token = null): array
    {
        $req = Http::timeout(20)->acceptJson();
        if ($token) {
            $req = $req->withToken($token);
        }
        $res = $method === 'GET' ? $req->get($this->url($path), $params) : $req->asJson()->send($method, $this->url($path), ['json' => $params]);
        $json = $res->json() ?? [];
        if ($res->failed() || isset($json['error'])) {
            $err = $json['error']['error_user_msg'] ?? $json['error']['message'] ?? ('HTTP '.$res->status());
            throw new RuntimeException($err);
        }

        return $json;
    }

    public function account(): ?WhatsAppAccount
    {
        return WhatsAppAccount::where('status', 'connected')->first();
    }

    /** Called after the store finishes Facebook login (Embedded Signup). */
    public function connect(string $code, string $wabaId, string $phoneNumberId, bool $coexistence, ?string $businessId = null): WhatsAppAccount
    {
        $tok = $this->graph('GET', 'oauth/access_token', [
            'client_id' => PlatformSetting::get('meta_app_id'),
            'client_secret' => PlatformSetting::get('meta_app_secret'),
            'code' => $code,
        ]);
        $token = $tok['access_token'] ?? throw new RuntimeException('Meta did not return an access token.');

        $this->graph('POST', "{$wabaId}/subscribed_apps", [], $token);
        if (! $coexistence) {
            try {
                $this->graph('POST', "{$phoneNumberId}/register", ['messaging_product' => 'whatsapp', 'pin' => (string) random_int(100000, 999999)], $token);
            } catch (RuntimeException $e) {
                if (! Str::contains(strtolower($e->getMessage()), 'already')) {
                    throw $e;
                }
            }
        }
        $info = $this->graph('GET', $phoneNumberId, ['fields' => 'display_phone_number,verified_name,quality_rating'], $token);

        $acc = WhatsAppAccount::updateOrCreate([], [
            'waba_id' => $wabaId, 'phone_number_id' => $phoneNumberId, 'business_id' => $businessId,
            'display_phone' => $info['display_phone_number'] ?? null, 'verified_name' => $info['verified_name'] ?? null,
            'quality_rating' => $info['quality_rating'] ?? null, 'access_token' => $token, 'coexistence' => $coexistence,
            'status' => 'connected', 'last_error' => null, 'connected_at' => now(),
        ]);
        if ($coexistence) {
            foreach (['smb_app_state_sync', 'history'] as $sync) {
                try {
                    $this->graph('POST', "{$phoneNumberId}/smb_app_data", ['messaging_product' => 'whatsapp', 'sync_type' => $sync], $token);
                } catch (RuntimeException) {
                    // optional: contacts / history sync
                }
            }
        }
        try {
            $this->submitTemplates($acc);
        } catch (RuntimeException $e) {
            $acc->update(['last_error' => 'Templates: '.$e->getMessage()]);
        }

        return $acc;
    }

    public function disconnect(): void
    {
        WhatsAppAccount::query()->delete();
    }

    /** Submits the standard templates for Meta approval (skips ones that already exist). */
    public function submitTemplates(?WhatsAppAccount $acc = null): array
    {
        $acc ??= $this->account() ?? throw new RuntimeException('WhatsApp is not connected.');
        $existing = collect($this->graph('GET', "{$acc->waba_id}/message_templates", ['fields' => 'name,status', 'limit' => 200], $acc->access_token)['data'] ?? [])
            ->pluck('status', 'name');
        foreach (self::TEMPLATES as $t) {
            if ($existing->has($t['name'])) {
                continue;
            }
            $res = $this->graph('POST', "{$acc->waba_id}/message_templates", [
                'name' => $t['name'], 'language' => 'en', 'category' => 'UTILITY',
                'components' => [['type' => 'BODY', 'text' => $t['body'], 'example' => ['body_text' => [$t['example']]]]],
            ], $acc->access_token);
            $existing[$t['name']] = $res['status'] ?? 'PENDING';
        }
        $acc->update(['templates' => $existing->only(array_column(self::TEMPLATES, 'name'))->all()]);

        return $acc->templates;
    }

    public function refreshTemplates(): array
    {
        $acc = $this->account() ?? throw new RuntimeException('WhatsApp is not connected.');
        $list = collect($this->graph('GET', "{$acc->waba_id}/message_templates", ['fields' => 'name,status', 'limit' => 200], $acc->access_token)['data'] ?? [])
            ->pluck('status', 'name')->only(array_column(self::TEMPLATES, 'name'));
        $info = $this->graph('GET', $acc->phone_number_id, ['fields' => 'display_phone_number,verified_name,quality_rating'], $acc->access_token);
        $acc->update(['templates' => $list->all(), 'quality_rating' => $info['quality_rating'] ?? $acc->quality_rating, 'verified_name' => $info['verified_name'] ?? $acc->verified_name]);

        return $acc->templates;
    }

    public static function number(?string $phone, Tenant $tenant): ?string
    {
        $d = preg_replace('/\D/', '', (string) $phone);
        if ($d === '') {
            return null;
        }
        if (str_starts_with($d, '00')) {
            $d = substr($d, 2);
        }
        if (str_starts_with($d, '0')) {
            $d = ($tenant->setting('whatsapp_country_code', '92') ?: '92').substr($d, 1);
        }

        return strlen($d) >= 10 ? $d : null;
    }

    protected static function clean(?string $v, int $max = 400): string
    {
        $v = trim(preg_replace('/\s+/', ' ', (string) $v)); // Meta rejects new lines and long spaces in parameters

        return $v === '' ? '-' : Str::limit($v, $max, '...');
    }

    protected function money(float $v, Tenant $tenant): string
    {
        $s = $tenant->allSettings();

        return trim(($s['currency_symbol'] ?? 'Rs').' '.number_format($v, (int) ($s['currency_decimals'] ?? 0)));
    }

    /** Sends one template message and logs it. */
    public function send(string $kind, ?string $phone, array $params, ?Model $source = null): WhatsAppMessage
    {
        $tenant = app(Tenancy::class)->tenant();
        $acc = $this->account();
        $to = self::number($phone, $tenant);
        $tpl = self::TEMPLATES[$kind]['name'];
        $params = array_map(fn ($p) => self::clean($p), $params);
        $msg = WhatsAppMessage::create(['kind' => $kind, 'to' => $to ?? (string) $phone, 'template' => $tpl, 'params' => $params,
            'source_type' => $source?->getMorphClass(), 'source_id' => $source?->getKey(), 'user_id' => auth()->id(), 'status' => 'queued']);
        try {
            if (! $acc) {
                throw new RuntimeException('WhatsApp is not connected.');
            }
            if (! $to) {
                throw new RuntimeException('No valid mobile number.');
            }
            $res = $this->graph('POST', "{$acc->phone_number_id}/messages", [
                'messaging_product' => 'whatsapp', 'to' => $to, 'type' => 'template',
                'template' => ['name' => $tpl, 'language' => ['code' => 'en'], 'components' => [[
                    'type' => 'body', 'parameters' => array_map(fn ($p) => ['type' => 'text', 'text' => $p], $params),
                ]]],
            ], $acc->access_token);
            $msg->update(['status' => 'sent', 'wamid' => $res['messages'][0]['id'] ?? null]);
        } catch (RuntimeException $e) {
            $msg->update(['status' => 'failed', 'error' => $e->getMessage()]);
        }

        return $msg;
    }

    public function sendSale(Sale $sale): WhatsAppMessage
    {
        $tenant = app(Tenancy::class)->tenant();
        $sale->loadMissing(['items.product:id,name,potency', 'customer']);
        $items = $sale->items->map(fn ($i) => trim(($i->product?->name).' '.($i->product?->potency))
            .($i->sale_mode === 'loose' ? ' '.(float) $i->loose_qty.$i->loose_unit : ' x'.(float) $i->quantity))->implode(', ');

        return $this->send('invoice', $sale->customer?->phone, [
            $sale->customer?->name ?: 'Customer', $tenant->name, $sale->invoice_no, $items,
            $this->money((float) $sale->grand_total, $tenant), $this->money((float) $sale->paid_amount, $tenant),
            $this->money(max(0, (float) $sale->grand_total - (float) $sale->paid_amount), $tenant),
        ], $sale);
    }

    public function sendVisit(ClinicVisit $v): WhatsAppMessage
    {
        $tenant = app(Tenancy::class)->tenant();
        $v->loadMissing(['doctor', 'sale.items.product:id,name,potency']);
        $items = collect($v->sale?->items ?? [])->map(fn ($i) => trim(($i->product?->name).' '.($i->product?->potency))
            .($i->sale_mode === 'loose' ? ' '.(float) $i->loose_qty.$i->loose_unit : ' x'.(float) $i->quantity))
            ->merge(array_filter([$v->med_tablets ? "Tablets {$v->med_tablets} g" : null, $v->med_syrup_ml ? "Drops {$v->med_syrup_ml} ML" : null]))->implode(', ');
        $msg = $this->send('visit', $v->patient_phone, [
            $v->patient_name, $tenant->name, $v->doctor?->name ?? 'Clinic counter', $items, $v->prescription, $v->advice,
            $v->follow_up_date ? $v->follow_up_date->format('D, d M Y') : '-', $this->money((float) $v->total, $tenant),
        ], $v);
        if ($msg->status === 'sent') {
            $v->forceFill(['rx_sent_at' => now()])->saveQuietly();
        }

        return $msg;
    }

    public function sendReminder(ClinicVisit $v): WhatsAppMessage
    {
        $tenant = app(Tenancy::class)->tenant();
        $v->loadMissing('doctor');
        $msg = $this->send('reminder', $v->patient_phone, [
            $v->patient_name, $tenant->name, $v->doctor?->name ?? 'the doctor', $v->follow_up_date?->format('D, d M Y'),
        ], $v);
        if ($msg->status === 'sent') {
            $v->forceFill(['reminder_sent_at' => now()])->saveQuietly();
        }

        return $msg;
    }

    /** Sends the due follow-up reminders of the current store. Returns how many were sent. */
    public function sendDueReminders(): int
    {
        $tenant = app(Tenancy::class)->tenant();
        if (! $tenant?->isPharmacy() || ! $this->account() || ! $tenant->setting('wa_auto_reminder', false)) {
            return 0;
        }
        $days = (int) $tenant->setting('wa_reminder_days_before', 1);
        $target = now()->addDays($days)->toDateString();
        $sent = 0;
        ClinicVisit::completed()->whereNull('reminder_sent_at')->whereNotNull('patient_phone')
            ->whereBetween('follow_up_date', [now()->toDateString(), $target])->limit(200)->get()
            ->each(function ($v) use (&$sent) {
                $sent += $this->sendReminder($v)->status === 'sent' ? 1 : 0;
            });

        return $sent;
    }

    /** Webhook: delivery / read status updates. */
    public static function handleWebhook(array $payload): void
    {
        foreach ($payload['entry'] ?? [] as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                foreach ($change['value']['statuses'] ?? [] as $st) {
                    $msg = WhatsAppMessage::withoutGlobalScopes()->where('wamid', $st['id'] ?? '')->first();
                    if (! $msg) {
                        continue;
                    }
                    $order = ['queued' => 0, 'sent' => 1, 'delivered' => 2, 'read' => 3, 'failed' => 4];
                    $new = $st['status'] ?? 'sent';
                    if (($order[$new] ?? 0) >= ($order[$msg->status] ?? 0)) {
                        $msg->update(['status' => $new, 'error' => isset($st['errors'][0]) ? ($st['errors'][0]['title'] ?? 'Failed') : $msg->error]);
                    }
                }
                if (($change['field'] ?? '') === 'message_template_status_update') {
                    $v = $change['value'];
                    $acc = WhatsAppAccount::withoutGlobalScopes()->where('waba_id', $entry['id'] ?? '')->first();
                    if ($acc && isset($v['message_template_name'])) {
                        $t = $acc->templates ?? [];
                        $t[$v['message_template_name']] = $v['event'] ?? 'PENDING';
                        $acc->update(['templates' => $t]);
                    }
                }
            }
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\ClinicVisit;
use App\Models\PlatformSetting;
use App\Models\Sale;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use RuntimeException;

class WhatsAppController extends Controller
{
    public function __construct(protected WhatsAppService $wa) {}

    public function index()
    {
        $tenant = $this->tenant();
        $acc = $this->wa->account();

        return Inertia::render('Settings/WhatsApp', [
            'ready' => WhatsAppService::platformReady(),
            'meta' => WhatsAppService::platformReady() ? [
                'app_id' => PlatformSetting::get('meta_app_id'), 'config_id' => PlatformSetting::get('meta_config_id'), 'version' => WhatsAppService::version(),
            ] : null,
            'account' => $acc?->only(['display_phone', 'verified_name', 'quality_rating', 'coexistence', 'templates', 'connected_at', 'last_error', 'waba_id']),
            'templates' => collect(WhatsAppService::TEMPLATES)->map(fn ($t, $k) => ['key' => $k, 'name' => $t['name'], 'body' => $t['body']])->values(),
            'automation' => array_intersect_key($tenant->allSettings(), array_flip(['wa_auto_invoice', 'wa_auto_visit', 'wa_auto_reminder', 'wa_reminder_days_before', 'wa_reminder_hour'])),
            'pharmacy' => $tenant->isPharmacy(),
            'messages' => WhatsAppMessage::with('user:id,name')->latest()->limit(50)->get(),
            'stats' => WhatsAppMessage::where('created_at', '>=', now()->startOfMonth())->selectRaw("COUNT(*) as total, SUM(CASE WHEN status IN ('sent','delivered','read') THEN 1 ELSE 0 END) as ok, SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed")->first(),
        ]);
    }

    public function connect(Request $request)
    {
        abort_unless(WhatsAppService::platformReady(), 422, 'WhatsApp is not enabled on this platform yet.');
        $data = $request->validate([
            'code' => ['required', 'string'],
            'waba_id' => ['required', 'string', 'max:40'],
            'phone_number_id' => ['required', 'string', 'max:40'],
            'business_id' => ['nullable', 'string', 'max:40'],
            'coexistence' => ['boolean'],
        ]);
        try {
            $acc = $this->wa->connect($data['code'], $data['waba_id'], $data['phone_number_id'], (bool) ($data['coexistence'] ?? false), $data['business_id'] ?? null);
        } catch (RuntimeException $e) {
            return back()->with('error', 'WhatsApp could not be connected: '.$e->getMessage());
        }
        AuditLog::record('whatsapp.connect', null, "WhatsApp {$acc->display_phone} connected");

        return back()->with('success', "WhatsApp {$acc->display_phone} connected. Message templates were sent to Meta for approval.");
    }

    public function disconnect()
    {
        $this->wa->disconnect();
        AuditLog::record('whatsapp.disconnect', null, 'WhatsApp disconnected');

        return back()->with('success', 'WhatsApp disconnected from the portal.');
    }

    public function templates()
    {
        try {
            $this->wa->submitTemplates();
            $this->wa->refreshTemplates();
        } catch (RuntimeException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', 'Template status updated.');
    }

    public function automation(Request $request)
    {
        $data = $request->validate([
            'wa_auto_invoice' => ['boolean'], 'wa_auto_visit' => ['boolean'], 'wa_auto_reminder' => ['boolean'],
            'wa_reminder_days_before' => ['required', 'integer', 'min:0', 'max:7'],
            'wa_reminder_hour' => ['required', 'integer', 'min:0', 'max:23'],
        ]);
        $tenant = $this->tenant();
        $tenant->settings = array_merge($tenant->settings ?? [], $data);
        $tenant->save();
        AuditLog::record('settings.whatsapp', null, 'WhatsApp automation changed', $data);

        return back()->with('success', 'WhatsApp automation saved.');
    }

    public function test(Request $request)
    {
        $data = $request->validate(['phone' => ['required', 'string', 'max:30']]);
        $tenant = $this->tenant();
        $msg = $this->wa->send('reminder', $data['phone'], [auth()->user()->name, $tenant->name, 'our team', now()->addDay()->format('D, d M Y')]);

        return back()->with($msg->status === 'sent' ? 'success' : 'error', $msg->status === 'sent' ? 'Test message sent.' : 'Not sent: '.$msg->error);
    }

    protected function reply($msg, string $what)
    {
        return back()->with($msg->status === 'sent' ? 'success' : 'error', $msg->status === 'sent' ? "{$what} sent on WhatsApp." : "{$what} not sent: {$msg->error}");
    }

    public function sendSale(Sale $sale)
    {
        return $this->reply($this->wa->sendSale($sale), 'Bill');
    }

    public function sendVisit(ClinicVisit $visit)
    {
        return $this->reply($this->wa->sendVisit($visit), 'Visit summary');
    }

    public function sendReminder(ClinicVisit $visit)
    {
        return $this->reply($this->wa->sendReminder($visit), 'Reminder');
    }
}

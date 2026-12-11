<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Models\WhatsAppAccount;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

/** Fera Solution's own Meta app, shared by every store for Embedded Signup. */
class WhatsAppController extends Controller
{
    public function edit()
    {
        if (! PlatformSetting::get('meta_webhook_token')) {
            PlatformSetting::put(['meta_webhook_token' => Str::random(32)]);
        }
        $s = PlatformSetting::settings();

        return Inertia::render('Platform/WhatsApp', [
            'settings' => [
                'meta_app_id' => $s['meta_app_id'] ?? '',
                'meta_config_id' => $s['meta_config_id'] ?? '',
                'meta_graph_version' => $s['meta_graph_version'] ?? 'v27.0',
                'has_secret' => ! empty($s['meta_app_secret']),
                'meta_webhook_token' => $s['meta_webhook_token'] ?? '',
            ],
            'webhookUrl' => url('/webhooks/whatsapp'),
            'domain' => request()->getHost(),
            'connected' => WhatsAppAccount::withoutGlobalScopes()->with('tenant:id,name,slug')->latest('connected_at')
                ->get(['id', 'tenant_id', 'display_phone', 'verified_name', 'status', 'coexistence', 'templates', 'connected_at']),
        ]);
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'meta_app_id' => ['nullable', 'string', 'max:40'],
            'meta_app_secret' => ['nullable', 'string', 'max:100'],
            'meta_config_id' => ['nullable', 'string', 'max:40'],
            'meta_graph_version' => ['required', 'regex:/^v\d+\.\d+$/'],
            'meta_webhook_token' => ['required', 'string', 'min:16', 'max:100'],
        ]);
        PlatformSetting::put($data);

        return back()->with('success', 'WhatsApp (Meta app) settings saved.');
    }
}

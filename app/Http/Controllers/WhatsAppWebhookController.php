<?php

namespace App\Http\Controllers;

use App\Models\PlatformSetting;
use App\Services\WhatsApp\WhatsAppService;
use Illuminate\Http\Request;

class WhatsAppWebhookController extends Controller
{
    /** Meta calls this once when the webhook is added in the app dashboard. */
    public function verify(Request $request)
    {
        $token = PlatformSetting::get('meta_webhook_token');
        if ($token && $request->query('hub_mode') === 'subscribe' && hash_equals($token, (string) $request->query('hub_verify_token'))) {
            return response((string) $request->query('hub_challenge'), 200);
        }

        return response('Forbidden', 403);
    }

    public function receive(Request $request)
    {
        $secret = PlatformSetting::get('meta_app_secret');
        $sig = (string) $request->header('X-Hub-Signature-256');
        if (! $secret || ! hash_equals('sha256='.hash_hmac('sha256', $request->getContent(), $secret), $sig)) {
            return response('Invalid signature', 401);
        }
        WhatsAppService::handleWebhook($request->json()->all());

        return response('OK', 200);
    }
}

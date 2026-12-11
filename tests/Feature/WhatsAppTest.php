<?php

namespace Tests\Feature;

use App\Models\ClinicVisit;
use App\Models\PlatformSetting;
use App\Models\Sale;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppMessage;
use App\Services\WhatsApp\WhatsAppService;
use App\Support\Tenancy;
use Database\Seeders\PharmacyDemoSeeder;
use Database\Seeders\PlatformSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WhatsAppTest extends TestCase
{
    use RefreshDatabase;

    protected string $s = '/friends-homoeo';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PlatformSeeder::class);
        $this->seed(PharmacyDemoSeeder::class);
        PlatformSetting::put(['meta_app_id' => '111', 'meta_app_secret' => 'shh', 'meta_config_id' => '222', 'meta_graph_version' => 'v27.0', 'meta_webhook_token' => 'verify-token-1234567890']);
        Http::fake([
            'graph.facebook.com/v27.0/oauth/access_token*' => Http::response(['access_token' => 'TOKEN']),
            'graph.facebook.com/v27.0/WABA1/subscribed_apps' => Http::response(['success' => true]),
            'graph.facebook.com/v27.0/WABA1/message_templates*' => Http::sequence()->push(['data' => []])->push(['id' => 't1', 'status' => 'PENDING'])
                ->push(['id' => 't2', 'status' => 'PENDING'])->push(['id' => 't3', 'status' => 'PENDING'])->whenEmpty(Http::response(['data' => [['name' => 'fera_bill_receipt', 'status' => 'APPROVED']]])),
            'graph.facebook.com/v27.0/PHONE1/messages' => Http::response(['messages' => [['id' => 'wamid.ABC']]]),
            'graph.facebook.com/v27.0/PHONE1/smb_app_data' => Http::response(['request_id' => 'r1']),
            'graph.facebook.com/v27.0/PHONE1*' => Http::response(['display_phone_number' => '+92 300 1234567', 'verified_name' => 'Shifa Homoeo', 'quality_rating' => 'GREEN']),
        ]);
    }

    protected function login(): User
    {
        $u = User::where('email', 'admin@friendshomoeo.com')->firstOrFail();
        app(Tenancy::class)->set(null);
        $this->actingAs($u);

        return $u;
    }

    public function test_connect_send_and_webhook(): void
    {
        $u = $this->login();
        $this->get($this->s.'/whatsapp')->assertOk();

        $this->post($this->s.'/whatsapp/connect', ['code' => 'CODE', 'waba_id' => 'WABA1', 'phone_number_id' => 'PHONE1', 'coexistence' => true])
            ->assertRedirect()->assertSessionHas('success');
        app(Tenancy::class)->set($u->tenant);
        $acc = WhatsAppAccount::first();
        $this->assertSame('PHONE1', $acc->phone_number_id);
        $this->assertSame('+92 300 1234567', $acc->display_phone);
        $this->assertSame('TOKEN', $acc->access_token);
        $this->assertCount(3, $acc->templates);
        Http::assertNotSent(fn ($r) => str_contains($r->url(), '/register'));

        $sale = Sale::whereHas('customer', fn ($q) => $q->whereNotNull('phone'))->where('channel', 'pos')->firstOrFail();
        $visit = ClinicVisit::completed()->whereNotNull('patient_phone')->firstOrFail();
        $visit->update(['follow_up_date' => now()->addDay()->toDateString(), 'reminder_sent_at' => null]);
        app(Tenancy::class)->set(null);

        $this->post($this->s.'/whatsapp/sale/'.$sale->id)->assertSessionHas('success');
        $this->post($this->s.'/whatsapp/visit/'.$visit->id)->assertSessionHas('success');
        $this->get($this->s.'/whatsapp')->assertOk();
        $this->get($this->s.'/pharmacy/clinic')->assertOk();

        app(Tenancy::class)->set($u->tenant);
        $this->assertGreaterThanOrEqual(2, WhatsAppMessage::where('status', 'sent')->count());
        $this->assertNotNull($visit->fresh()->rx_sent_at);
        app(WhatsAppService::class)->sendDueReminders();
        $this->assertNotNull($visit->fresh()->reminder_sent_at);
        Http::assertSent(fn ($r) => str_contains($r->url(), 'PHONE1/messages') && $r['template']['name'] === 'fera_bill_receipt' && $r['to'] !== '');
        app(Tenancy::class)->set(null);

        // webhook verification + delivery status
        $this->get('/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-token-1234567890&hub.challenge=42')->assertOk()->assertSee('42');
        $this->get('/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42')->assertForbidden();
        $body = json_encode(['entry' => [['id' => 'WABA1', 'changes' => [['field' => 'messages', 'value' => ['statuses' => [['id' => 'wamid.ABC', 'status' => 'read']]]]]]]]);
        $this->call('POST', '/webhooks/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $body, 'shh')], $body)->assertOk();
        $this->call('POST', '/webhooks/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=bad'], $body)->assertStatus(401);
        $this->assertSame('read', WhatsAppMessage::withoutGlobalScopes()->where('wamid', 'wamid.ABC')->first()->status);

        $this->post($this->s.'/whatsapp/disconnect')->assertRedirect();
        $this->assertSame(0, WhatsAppAccount::withoutGlobalScopes()->count());
    }

    public function test_platform_admin_settings_page(): void
    {
        $admin = User::where('is_platform_admin', true)->first() ?? User::whereNull('tenant_id')->first();
        $this->assertNotNull($admin);
        $this->actingAs($admin);
        $this->get('/platform/whatsapp')->assertOk();
        $this->post('/platform/whatsapp', ['meta_app_id' => '999', 'meta_app_secret' => '', 'meta_config_id' => '333', 'meta_graph_version' => 'v27.0', 'meta_webhook_token' => 'abcdefghijklmnop1234'])->assertRedirect();
        $this->assertSame('999', PlatformSetting::get('meta_app_id'));
        $this->assertSame('shh', PlatformSetting::get('meta_app_secret'));
    }
}

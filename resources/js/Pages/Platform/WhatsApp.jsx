import { useForm } from '@inertiajs/react';
import { Copy, ExternalLink } from 'lucide-react';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Badge, Button, Card, Input, PageHeader, Table } from '@/Components/ui';
import { dateTime } from '@/lib/format';

function CopyField({ label, value }) {
    return (
        <div>
            <label className="label">{label}</label>
            <div className="flex gap-2">
                <input className="input font-mono text-xs" readOnly value={value} />
                <Button variant="secondary" icon={Copy} onClick={() => navigator.clipboard?.writeText(value)}>Copy</Button>
            </div>
        </div>
    );
}

export default function PlatformWhatsApp({ settings, webhookUrl, domain, connected }) {
    const f = useForm({ meta_app_id: settings.meta_app_id, meta_app_secret: '', meta_config_id: settings.meta_config_id, meta_graph_version: settings.meta_graph_version, meta_webhook_token: settings.meta_webhook_token });
    const ready = settings.meta_app_id && settings.has_secret && settings.meta_config_id;

    return (
        <PlatformLayout title="WhatsApp">
            <PageHeader title="WhatsApp (Meta app)" subtitle="Fera Solution's Meta app. Every store uses it to log in with Facebook and link its own WhatsApp number." actions={ready ? <Badge color="green">Enabled for stores</Badge> : <Badge color="yellow">Not set up</Badge>} />
            <div className="grid gap-6 lg:grid-cols-5">
                <Card title="App credentials" className="lg:col-span-3">
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); f.post(route('platform.whatsapp.update'), { preserveScroll: true, onSuccess: () => f.reset('meta_app_secret') }); }}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="App ID" value={f.data.meta_app_id} onChange={(e) => f.setData('meta_app_id', e.target.value.trim())} error={f.errors.meta_app_id} />
                            <Input label={settings.has_secret ? 'App secret (saved, leave blank to keep)' : 'App secret'} type="password" value={f.data.meta_app_secret} onChange={(e) => f.setData('meta_app_secret', e.target.value.trim())} error={f.errors.meta_app_secret} />
                            <Input label="Embedded Signup configuration ID" value={f.data.meta_config_id} onChange={(e) => f.setData('meta_config_id', e.target.value.trim())} error={f.errors.meta_config_id} hint="Facebook Login for Business → Configurations" />
                            <Input label="Graph API version" value={f.data.meta_graph_version} onChange={(e) => f.setData('meta_graph_version', e.target.value.trim())} error={f.errors.meta_graph_version} />
                        </div>
                        <CopyField label="Webhook callback URL" value={webhookUrl} />
                        <Input label="Webhook verify token" value={f.data.meta_webhook_token} onChange={(e) => f.setData('meta_webhook_token', e.target.value.trim())} error={f.errors.meta_webhook_token} />
                        <div className="flex justify-end"><Button type="submit" loading={f.processing}>Save</Button></div>
                    </form>
                </Card>
                <Card title="One-time setup in Meta" className="lg:col-span-2">
                    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
                        <li>Open <a className="text-brand-600 hover:underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps <ExternalLink className="inline h-3 w-3" /></a> and create an app of type <b>Business</b>, owned by the Fera Solution business portfolio.</li>
                        <li>Add the products <b>WhatsApp</b> and <b>Facebook Login for Business</b>.</li>
                        <li>Facebook Login for Business → Settings: add <code className="rounded bg-slate-100 px-1">{domain}</code> to Allowed domains and to Valid OAuth redirect URIs (https), and turn on <b>Login with the JavaScript SDK</b>.</li>
                        <li>Facebook Login for Business → Configurations → Create, choose <b>WhatsApp Embedded Signup</b>. Copy its configuration ID here.</li>
                        <li>App settings → Basic: copy App ID and App secret here.</li>
                        <li>WhatsApp → Configuration → Webhook: paste the callback URL and verify token, then subscribe to <b>messages</b> and <b>message_template_status_update</b>.</li>
                        <li>Complete business verification and request <b>Tech Provider</b> access (App review for whatsapp_business_management and whatsapp_business_messaging) so other businesses can connect.</li>
                    </ol>
                </Card>
            </div>
            <Card title={`Connected stores (${connected.length})`} padded={false} className="mt-6">
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Store</th><th className="th">Number</th><th className="th">Name</th><th className="th">Mode</th><th className="th">Templates</th><th className="th">Connected</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {connected.map((c) => (
                            <tr key={c.id}><td className="td font-medium">{c.tenant?.name}</td><td className="td">{c.display_phone}</td><td className="td">{c.verified_name}</td><td className="td">{c.coexistence ? 'App + API' : 'API only'}</td>
                                <td className="td text-xs">{Object.entries(c.templates || {}).map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}</td><td className="td text-slate-500">{c.connected_at ? dateTime(c.connected_at) : ''}</td></tr>
                        ))}
                        {!connected.length && <tr><td colSpan={6} className="td text-slate-500">No store has linked WhatsApp yet.</td></tr>}
                    </tbody>
                </Table>
            </Card>
        </PlatformLayout>
    );
}

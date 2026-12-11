import { router, useForm } from '@inertiajs/react';
import { CheckCircle2, MessageCircle, RefreshCw, Smartphone, Unplug, Send, Clock, AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, PageHeader, Table, Toggle, cx } from '@/Components/ui';
import { dateTime, label, usePermissions } from '@/lib/format';

const TPL_COLOR = { APPROVED: 'green', PENDING: 'yellow', IN_APPEAL: 'yellow', REJECTED: 'red', PAUSED: 'red', DISABLED: 'red' };
const MSG_COLOR = { sent: 'blue', delivered: 'green', read: 'green', failed: 'red', queued: 'gray' };
const KIND = { invoice: 'Bill', visit: 'Visit summary', reminder: 'Check-up reminder' };

function useFacebookSdk(meta) {
    const [ready, setReady] = useState(!!window.FB);
    useEffect(() => {
        if (!meta || window.FB) return;
        window.fbAsyncInit = () => {
            window.FB.init({ appId: meta.app_id, autoLogAppEvents: true, xfbml: false, version: meta.version });
            setReady(true);
        };
        const s = document.createElement('script');
        s.src = 'https://connect.facebook.net/en_US/sdk.js';
        s.async = true;
        s.defer = true;
        s.crossOrigin = 'anonymous';
        document.body.appendChild(s);
    }, [meta]);
    return ready;
}

export default function WhatsAppSettings({ ready, meta, account, templates, automation, pharmacy, messages, stats }) {
    const can = usePermissions();
    const sdk = useFacebookSdk(meta);
    const session = useRef({});
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState(null);
    const auto = useForm({ ...automation });
    const test = useForm({ phone: '' });

    useEffect(() => {
        const onMessage = (event) => {
            if (!String(event.origin).endsWith('facebook.com')) return;
            try {
                const d = JSON.parse(event.data);
                if (d.type !== 'WA_EMBEDDED_SIGNUP') return;
                if (String(d.event).startsWith('FINISH')) {
                    session.current = { ...session.current, waba_id: d.data?.waba_id, phone_number_id: d.data?.phone_number_id, business_id: d.data?.business_id };
                    finish();
                } else if (d.event === 'CANCEL') {
                    setBusy(false);
                    setProblem(d.data?.error_message ? `Facebook: ${d.data.error_message}` : 'Signup was closed before finishing.');
                }
            } catch {
                // not a JSON message from the signup popup
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    const finish = () => {
        const s = session.current;
        if (!s.code || !s.waba_id || !s.phone_number_id) return; // wait for both the login code and the session info
        router.post(route('whatsapp.connect'), { code: s.code, waba_id: s.waba_id, phone_number_id: s.phone_number_id, business_id: s.business_id ?? null, coexistence: !!s.coexistence },
            { preserveScroll: true, onFinish: () => { setBusy(false); session.current = {}; } });
    };

    const launch = (coexistence) => {
        setProblem(null);
        setBusy(true);
        session.current = { coexistence };
        window.FB.login((res) => {
            if (res.authResponse?.code) {
                session.current.code = res.authResponse.code;
                finish();
            } else {
                setBusy(false);
                setProblem('Facebook login was cancelled.');
            }
        }, {
            config_id: meta.config_id,
            response_type: 'code',
            override_default_response_type: true,
            extras: { setup: {}, sessionInfoVersion: '3', ...(coexistence ? { featureType: 'whatsapp_business_app_onboarding' } : {}) },
        });
    };

    const approved = account && templates.every((t) => (account.templates || {})[t.name] === 'APPROVED');

    return (
        <AppLayout title="WhatsApp">
            <PageHeader title="WhatsApp" subtitle="Link your own WhatsApp number. Bills, visit summaries and check-up reminders then go out from your number automatically." />

            {!ready && (
                <Card><div className="flex items-start gap-3 text-sm text-slate-600"><AlertTriangle className="mt-0.5 h-5 w-5 text-amber-500" /> WhatsApp linking is being set up by Fera Solution. Until then the WhatsApp buttons open WhatsApp with the message ready to send.</div></Card>
            )}

            {ready && !account && (
                <Card>
                    <div className="mx-auto max-w-2xl py-4 text-center">
                        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><MessageCircle className="h-7 w-7" /></div>
                        <h2 className="mt-4 text-xl font-bold text-slate-900">Connect your WhatsApp Business number</h2>
                        <p className="mt-2 text-sm text-slate-600">Log in with Facebook, choose your business and WhatsApp number, and it links to this portal. Takes about 2 minutes.</p>
                        <div className="mt-6 grid gap-4 text-left sm:grid-cols-2">
                            <button disabled={!sdk || busy || !can('settings.edit')} onClick={() => launch(true)} className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-5 transition hover:border-emerald-500 disabled:opacity-50">
                                <Smartphone className="h-6 w-6 text-emerald-600" />
                                <div className="mt-2 font-semibold text-slate-900">I already use WhatsApp Business app</div>
                                <div className="mt-1 text-xs text-slate-600">Keep chatting on your phone as usual. The portal sends bills and reminders from the same number.</div>
                                <Badge color="green" className="mt-3">Recommended</Badge>
                            </button>
                            <button disabled={!sdk || busy || !can('settings.edit')} onClick={() => launch(false)} className="rounded-2xl border-2 border-slate-200 p-5 transition hover:border-brand-500 disabled:opacity-50">
                                <MessageCircle className="h-6 w-6 text-brand-600" />
                                <div className="mt-2 font-semibold text-slate-900">Use a new number</div>
                                <div className="mt-1 text-xs text-slate-600">A number that is not on WhatsApp yet. You verify it by SMS or call inside the Facebook window.</div>
                            </button>
                        </div>
                        {busy && <p className="mt-4 text-sm text-slate-500">Finish the steps in the Facebook window...</p>}
                        {!sdk && <p className="mt-4 text-sm text-slate-500">Loading Facebook...</p>}
                        {problem && <p className="mt-4 text-sm text-rose-600">{problem}</p>}
                        <ul className="mx-auto mt-6 max-w-md space-y-1 text-left text-xs text-slate-500">
                            <li>• You need a Facebook account that is admin of your business (or one is created in the window).</li>
                            <li>• For the first option, update the WhatsApp Business app on your phone and keep it close: Facebook shows a code to confirm.</li>
                            <li>• Meta charges per message sent from the portal (about $0.015 in Pakistan), billed to your Meta business account.</li>
                        </ul>
                    </div>
                </Card>
            )}

            {account && (
                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="space-y-6 lg:col-span-2">
                        <Card>
                            <div className="flex flex-wrap items-center gap-4">
                                <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-6 w-6" /></div>
                                <div className="flex-1">
                                    <div className="text-lg font-bold text-slate-900">{account.display_phone}</div>
                                    <div className="text-sm text-slate-600">{account.verified_name} · {account.coexistence ? 'WhatsApp Business app + portal' : 'Portal only'}{account.quality_rating ? ` · quality ${account.quality_rating}` : ''}</div>
                                </div>
                                <Badge color="green">Connected</Badge>
                                {can('settings.edit') && <Button variant="ghost" size="sm" className="text-rose-600" icon={Unplug} onClick={() => confirm('Disconnect WhatsApp from the portal? Your number keeps working on your phone.') && router.post(route('whatsapp.disconnect'))}>Disconnect</Button>}
                            </div>
                            {account.last_error && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{account.last_error}</p>}
                        </Card>

                        <Card title="Message templates" actions={can('settings.edit') && <Button size="sm" variant="secondary" icon={RefreshCw} onClick={() => router.post(route('whatsapp.templates'), {}, { preserveScroll: true })}>Refresh status</Button>}>
                            <p className="mb-3 text-xs text-slate-500">Meta approves every message format once, usually within a day. Messages start going out when a template shows Approved.</p>
                            <div className="space-y-3">
                                {templates.map((t) => {
                                    const st = (account.templates || {})[t.name];
                                    return (
                                        <div key={t.key} className="rounded-xl border border-slate-200 p-3">
                                            <div className="flex items-center justify-between"><span className="font-semibold text-slate-800">{KIND[t.key]}</span><Badge color={TPL_COLOR[st] ?? 'gray'}>{st ? label(st.toLowerCase()) : 'Not submitted'}</Badge></div>
                                            <p className="mt-1 text-xs text-slate-500">{t.body}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>

                        <Card title="Sent messages" padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Time</th><th className="th">Type</th><th className="th">To</th><th className="th">By</th><th className="th">Status</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {messages.map((m) => (
                                        <tr key={m.id}>
                                            <td className="td text-slate-600">{dateTime(m.created_at)}</td>
                                            <td className="td">{KIND[m.kind] ?? m.kind}<div className="text-xs text-slate-400">{m.params?.[0]}</div></td>
                                            <td className="td font-mono text-xs">{m.to}</td>
                                            <td className="td text-slate-500">{m.user?.name ?? 'Automatic'}</td>
                                            <td className="td"><Badge color={MSG_COLOR[m.status]}>{label(m.status)}</Badge>{m.error && <div className="mt-1 max-w-xs text-xs whitespace-normal text-rose-600">{m.error}</div>}</td>
                                        </tr>
                                    ))}
                                    {!messages.length && <tr><td colSpan={5} className="td text-slate-500">Nothing sent yet.</td></tr>}
                                </tbody>
                            </Table>
                        </Card>
                    </div>

                    <div className="space-y-6">
                        <Card title="This month">
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div><div className="text-2xl font-bold">{stats?.total ?? 0}</div><div className="text-xs text-slate-500">Total</div></div>
                                <div><div className="text-2xl font-bold text-emerald-600">{stats?.ok ?? 0}</div><div className="text-xs text-slate-500">Sent</div></div>
                                <div><div className="text-2xl font-bold text-rose-600">{stats?.failed ?? 0}</div><div className="text-xs text-slate-500">Failed</div></div>
                            </div>
                        </Card>
                        <Card title="Send automatically">
                            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); auto.transform((d) => ({ ...d, wa_auto_invoice: d.wa_auto_invoice ? 1 : 0, wa_auto_visit: d.wa_auto_visit ? 1 : 0, wa_auto_reminder: d.wa_auto_reminder ? 1 : 0 })); auto.post(route('whatsapp.automation'), { preserveScroll: true }); }}>
                                <Toggle checked={!!auto.data.wa_auto_invoice} onChange={(v) => auto.setData('wa_auto_invoice', v)} label="Bill to customer after every counter sale (when the customer has a mobile)" />
                                {pharmacy && (
                                    <>
                                        <Toggle checked={!!auto.data.wa_auto_visit} onChange={(v) => auto.setData('wa_auto_visit', v)} label="Visit summary to patient at clinic checkout" />
                                        <Toggle checked={!!auto.data.wa_auto_reminder} onChange={(v) => auto.setData('wa_auto_reminder', v)} label="Check-up reminder before the next visit" />
                                        {auto.data.wa_auto_reminder && (
                                            <div className="grid grid-cols-2 gap-3">
                                                <Input label="Days before" type="number" value={auto.data.wa_reminder_days_before} onChange={(e) => auto.setData('wa_reminder_days_before', e.target.value)} error={auto.errors.wa_reminder_days_before} />
                                                <Input label="Send from (hour)" type="number" value={auto.data.wa_reminder_hour} onChange={(e) => auto.setData('wa_reminder_hour', e.target.value)} error={auto.errors.wa_reminder_hour} hint="24h, e.g. 10 = 10 AM" />
                                            </div>
                                        )}
                                    </>
                                )}
                                {can('settings.edit') && <Button type="submit" className="w-full" loading={auto.processing}>Save</Button>}
                            </form>
                        </Card>
                        {can('settings.edit') && (
                            <Card title="Test message">
                                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); test.post(route('whatsapp.test'), { preserveScroll: true }); }}>
                                    <input className="input" placeholder="0300-1234567" value={test.data.phone} onChange={(e) => test.setData('phone', e.target.value)} />
                                    <Button type="submit" icon={Send} loading={test.processing} disabled={!approved}>Send</Button>
                                </form>
                                {!approved && <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" /> Available once templates are approved.</p>}
                            </Card>
                        )}
                    </div>
                </div>
            )}
        </AppLayout>
    );
}

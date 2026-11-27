import { useForm, usePage } from '@inertiajs/react';
import { History, Save } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, Input, PageHeader, Pagination, Table } from '@/Components/ui';
import { dateTime, useCurrency, usePermissions } from '@/lib/format';

const OVERRIDES = ['22', '21', '20', '18', '14'];

export default function Rates({ current, currentRaw, history }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const tola = Number(tenant.settings.tola_g);
    const { data, setData, post, processing, errors } = useForm({
        gold24_sell_tola: currentRaw?.gold24_sell_tola ?? '',
        gold24_buy_tola: currentRaw?.gold24_buy_tola ?? '',
        silver_sell_tola: currentRaw?.silver_sell_tola ?? '',
        silver_buy_tola: currentRaw?.silver_buy_tola ?? '',
        karat_rates: Object.fromEntries(OVERRIDES.map((k) => [k, { sell: '', buy: '' }])),
        note: '',
    });
    const derived = (k, side) => {
        const base = Number(side === 'sell' ? data.gold24_sell_tola : data.gold24_buy_tola) || 0;
        return Math.round((base * Number(k)) / 24);
    };
    const setK = (k, side, v) => setData('karat_rates', { ...data.karat_rates, [k]: { ...data.karat_rates[k], [side]: v.replace(/[^0-9.]/g, '') } });

    return (
        <AppLayout title="Gold & silver rates">
            <PageHeader title="Gold & silver rates" subtitle="Enter today's rates per tola. Every invoice keeps the rate it was billed at, so changing today's rate never changes old invoices." />

            <div className="grid gap-6 lg:grid-cols-3">
                <Card title="Current rate card" className="lg:col-span-1">
                    {current.id ? (
                        <>
                            <p className="mb-3 text-xs text-slate-500">Since {dateTime(current.effective_at)}</p>
                            <Table className="-mx-5">
                                <thead className="bg-slate-50/70"><tr><th className="th">Metal</th><th className="th text-right">Sell / tola</th><th className="th text-right">Buy / tola</th><th className="th text-right">Sell / g</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {Object.entries(current.tola).map(([k, r]) => (
                                        <tr key={k}>
                                            <td className="td font-semibold">{k === 'silver' ? 'Silver' : `Gold ${k}`} {r.overridden && <Badge color="blue">set</Badge>}</td>
                                            <td className="td text-right">{fmt(r.sell)}</td>
                                            <td className="td text-right text-slate-600">{fmt(r.buy)}</td>
                                            <td className="td text-right text-slate-500">{fmt(Number(r.sell) / tola)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </>
                    ) : (
                        <Empty title="No rate entered yet" text="Enter today's rate to start billing." />
                    )}
                </Card>

                {can('rates.edit') && (
                    <Card title="Enter new rates" className="lg:col-span-2">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                post(route('jw.rates.store'), { preserveScroll: true, onSuccess: () => setData('note', '') });
                            }}
                        >
                            <div className="grid gap-4 sm:grid-cols-4">
                                <Input label="24K sell / tola" value={data.gold24_sell_tola} onChange={(e) => setData('gold24_sell_tola', e.target.value)} error={errors.gold24_sell_tola} />
                                <Input label="24K buy / tola" value={data.gold24_buy_tola} onChange={(e) => setData('gold24_buy_tola', e.target.value)} error={errors.gold24_buy_tola} />
                                <Input label="Silver sell / tola" value={data.silver_sell_tola} onChange={(e) => setData('silver_sell_tola', e.target.value)} error={errors.silver_sell_tola} />
                                <Input label="Silver buy / tola" value={data.silver_buy_tola} onChange={(e) => setData('silver_buy_tola', e.target.value)} error={errors.silver_buy_tola} />
                            </div>
                            <p className="mt-3 text-xs text-slate-500">
                                24K per gram: sell {fmt(Number(data.gold24_sell_tola || 0) / tola)} · buy {fmt(Number(data.gold24_buy_tola || 0) / tola)} (1 tola = {tola} g)
                            </p>

                            <div className="mt-5">
                                <div className="mb-2 text-sm font-semibold text-slate-700">Karat rates per tola <span className="font-normal text-slate-500">(leave blank to calculate from 24K)</span></div>
                                <div className="overflow-hidden rounded-xl border border-slate-200">
                                    <table className="min-w-full divide-y divide-slate-100 text-sm">
                                        <thead className="bg-slate-50"><tr><th className="th">Karat</th><th className="th">Sell / tola</th><th className="th">Buy / tola</th></tr></thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {OVERRIDES.map((k) => (
                                                <tr key={k}>
                                                    <td className="px-4 py-2 font-semibold">{k}K</td>
                                                    <td className="px-4 py-2"><input className="input" placeholder={derived(k, 'sell').toLocaleString()} value={data.karat_rates[k].sell} onChange={(e) => setK(k, 'sell', e.target.value)} /></td>
                                                    <td className="px-4 py-2"><input className="input" placeholder={derived(k, 'buy').toLocaleString()} value={data.karat_rates[k].buy} onChange={(e) => setK(k, 'buy', e.target.value)} /></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            <Input className="mt-4" label="Note" value={data.note} onChange={(e) => setData('note', e.target.value)} placeholder="e.g. Sarafa association rate 11:00 AM" />
                            <div className="mt-4"><Button type="submit" icon={Save} loading={processing}>Save rates</Button></div>
                        </form>
                    </Card>
                )}
            </div>

            <Card title={<span className="flex items-center gap-2"><History className="h-4 w-4" /> Rate history</span>} padded={false} className="mt-6">
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date & time</th><th className="th text-right">24K sell</th><th className="th text-right">24K buy</th><th className="th text-right">Silver sell</th><th className="th">Karat overrides</th><th className="th">Entered by</th><th className="th">Note</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {history.data.map((r) => (
                            <tr key={r.id}>
                                <td className="td">{dateTime(r.effective_at)}</td>
                                <td className="td text-right font-semibold">{fmt(r.gold24_sell_tola)}</td>
                                <td className="td text-right">{fmt(r.gold24_buy_tola)}</td>
                                <td className="td text-right">{fmt(r.silver_sell_tola)}</td>
                                <td className="td text-xs text-slate-500">{r.karat_rates ? Object.entries(r.karat_rates).map(([k, v]) => `${k}K ${v.sell ?? ''}`).join(', ') : '-'}</td>
                                <td className="td text-slate-600">{r.user?.name}</td>
                                <td className="td text-slate-500">{r.note}</td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
                <Pagination meta={history} />
            </Card>
        </AppLayout>
    );
}

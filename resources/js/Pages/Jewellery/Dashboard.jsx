import { Link, usePage } from '@inertiajs/react';
import { Banknote, Gem, Scale, Sparkles, Recycle, Clock, Wallet, ScanBarcode, FilePlus2, BarChart3, ShoppingBag, Wrench } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AppLayout from '@/Layouts/AppLayout';
import RateStrip from '@/Components/RateStrip';
import { Badge, Card, Empty, PageHeader, StatCard, StatusBadge } from '@/Components/ui';
import { dateTime, grams, inTola, useCurrency, usePermissions } from '@/lib/format';

export default function JewelleryDashboard({ stats, chart, recent, byKarat }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { auth, tenant } = usePage().props;
    const units = { tola: tenant.settings.tola_g };
    const s = stats.stock;

    const quick = [
        { label: 'New Sale', icon: ScanBarcode, href: route('jw.pos'), perm: 'pos.view', tone: 'bg-emerald-600 text-white hover:bg-emerald-700' },
        { label: 'Add Item', icon: FilePlus2, href: route('jw.items.create'), perm: 'products.create', tone: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50' },
        { label: 'Old Gold / Exchange', icon: Recycle, href: route('jw.oldgold.create'), perm: 'oldgold.create', tone: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50' },
        { label: 'Update Rates', icon: Sparkles, href: route('jw.rates.index'), perm: 'rates.edit', tone: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50' },
        { label: 'Invoices', icon: BarChart3, href: route('jw.invoices.index'), perm: 'sales.view', tone: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50' },
    ].filter((q) => can(q.perm));

    return (
        <AppLayout title="Dashboard">
            <PageHeader title={`Assalam o Alaikum, ${auth.user.name.split(' ')[0]}`} subtitle={`${tenant.name} · ${tenant.branch?.name}`} />
            <div className="mb-6"><RateStrip /></div>

            <div className="mb-6 flex flex-wrap gap-2">
                {quick.map((q) => (
                    <Link key={q.label} href={q.href} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xs ${q.tone}`}>
                        <q.icon className="h-4 w-4" /> {q.label}
                    </Link>
                ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Today's sales" value={fmt(stats.today_sales)} hint={`${stats.today_invoices} invoices`} icon={ShoppingBag} tone="green" />
                <StatCard label="Old gold bought today" value={fmt(stats.today_purchases)} hint={`${grams(stats.today_old_gold_g)} fine received`} icon={Recycle} tone="amber" />
                <StatCard label="Cash & payments today" value={fmt(stats.today_cash)} icon={Banknote} tone="sky" />
                <StatCard label="Outstanding (customers)" value={fmt(stats.outstanding)} hint={`Today ${fmt(stats.today_outstanding)}`} icon={Wallet} tone="rose" />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Pieces in stock" value={s.pieces} hint={`${stats.available} available · ${stats.reserved} reserved · ${stats.repair} repair`} icon={Gem} tone="violet" />
                <StatCard label="Gold stock (net)" value={grams(s.gold)} hint={`${inTola(s.gold, units)} tola · gross ${grams(s.gross)}`} icon={Scale} tone="amber" />
                <StatCard label="Fine gold equivalent" value={grams(s.fine)} hint={`${inTola(s.fine, units)} tola pure (24K)`} icon={Sparkles} tone="indigo" />
                <StatCard label="Silver in stock" value={grams(s.silver)} icon={Wrench} tone="sky" />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-3">
                <Card title="Sales, last 14 days" className="xl:col-span-2">
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v)} />
                                <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                <Bar dataKey="sales" fill="#d97706" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
                <Card title="Stock by karat" padded={false}>
                    {byKarat.length ? (
                        <ul className="divide-y divide-slate-100">
                            {byKarat.map((k) => (
                                <li key={k.karat ?? 'none'} className="flex items-center justify-between px-5 py-3 text-sm">
                                    <span className="flex items-center gap-2"><Badge color="yellow">{k.karat ?? 'N/A'}</Badge> {k.pieces} pcs</span>
                                    <span className="text-right"><span className="font-semibold">{grams(k.net)}</span><span className="block text-xs text-slate-500">{grams(k.fine)} fine</span></span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty title="No stock yet" />
                    )}
                </Card>
            </div>

            <Card title="Recent transactions" padded={false} className="mt-6">
                {recent.length ? (
                    <ul className="divide-y divide-slate-100">
                        {recent.map((r) => (
                            <li key={`${r.kind}-${r.id}`}>
                                <Link href={r.kind === 'sale' ? route('jw.invoices.show', r.id) : route('jw.oldgold.show', r.id)} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                                    <div className="flex items-center gap-3">
                                        <div className={`rounded-lg p-2 ${r.kind === 'sale' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                                            {r.kind === 'sale' ? <ShoppingBag className="h-4 w-4" /> : <Recycle className="h-4 w-4" />}
                                        </div>
                                        <div>
                                            <div className="text-sm font-medium text-slate-800">{r.ref} · {r.who}</div>
                                            <div className="flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3 w-3" /> {dateTime(r.at)}</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-sm font-semibold">{r.kind === 'sale' ? '' : '-'}{fmt(r.amount)}</div>
                                        <StatusBadge status={r.status} />
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty title="No transactions yet" />
                )}
            </Card>
        </AppLayout>
    );
}

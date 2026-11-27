import { Link } from '@inertiajs/react';
import { Building, DollarSign, Users, Activity } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Card, PageHeader, StatCard, StatusBadge } from '@/Components/ui';
import { date, money } from '@/lib/format';

export default function PlatformDashboard({ stats, chart, recent, plans, system }) {
    return (
        <PlatformLayout title="Platform overview">
            <PageHeader title="Platform overview" subtitle="All stores running on Fera StockPro." />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Stores" value={stats.tenants} hint={`${stats.active} active · ${stats.trial} trial · ${stats.suspended} suspended`} icon={Building} />
                <StatCard label="Monthly recurring revenue" value={money(stats.mrr)} hint="Active paid stores" icon={DollarSign} tone="green" />
                <StatCard label="Store users" value={stats.users} icon={Users} tone="violet" />
                <StatCard label="Sales processed (month)" value={money(stats.sales_volume)} hint="Across all stores" icon={Activity} tone="sky" />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card title="New stores per month" className="lg:col-span-2">
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                <Bar dataKey="signups" fill="#6366f1" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
                <Card title="System status">
                    <dl className="space-y-2 text-sm">
                        {[['Database', system.database], ['PHP', system.php], ['Laravel', system.laravel], ['Environment', system.environment], ['Timezone', system.timezone], ['Free disk', system.disk_free_gb ? `${system.disk_free_gb} GB` : 'n/a']].map(([k, v]) => (
                            <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className={`font-medium ${v === 'Error' ? 'text-rose-600' : v === 'Connected' ? 'text-emerald-600' : ''}`}>{v}</dd></div>
                        ))}
                    </dl>
                </Card>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card title="Latest stores" padded={false} className="lg:col-span-2" actions={<Link href={route('platform.tenants.index')} className="text-xs font-semibold text-brand-600 hover:underline">View all</Link>}>
                    <ul className="divide-y divide-slate-100">
                        {recent.map((t) => (
                            <li key={t.id}>
                                <Link href={route('platform.tenants.show', t.slug)} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                                    <div><div className="font-medium text-slate-800">{t.name}</div><div className="text-xs text-slate-500">/{t.slug} · joined {date(t.created_at)}</div></div>
                                    <div className="flex items-center gap-2"><span className="text-xs text-slate-500">{t.plan?.name}</span><StatusBadge status={t.status} /></div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </Card>
                <Card title="Plans" padded={false}>
                    <ul className="divide-y divide-slate-100">
                        {plans.map((p) => (
                            <li key={p.id} className="flex justify-between px-5 py-3 text-sm"><span>{p.name} <span className="text-slate-400">({money(p.price_monthly)})</span></span><span className="font-semibold">{p.tenants_count} stores</span></li>
                        ))}
                    </ul>
                </Card>
            </div>
        </PlatformLayout>
    );
}

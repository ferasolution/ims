import { router } from '@inertiajs/react';
import { AlertTriangle, CalendarClock, Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter, cx } from '@/Components/ui';
import { date, qty, useCurrency, usePermissions } from '@/lib/format';

const VIEWS = { expiring: 'Expiring soon', expired: 'Expired', all: 'All batches' };

export default function Batches({ rows, filters, days, summary, branches }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const daysLeft = (d) => (d ? Math.round((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 86400000) : null);

    return (
        <AppLayout title="Batches & expiry">
            <PageHeader title="Batches & expiry" subtitle={`Batch-wise stock with manufacturing and expiry dates. Alerts start ${days} days before expiry (change in Settings).`} />
            <div className="mb-5 grid gap-4 sm:grid-cols-3">
                <StatCard label="Expired batches in stock" value={summary.expired} icon={AlertTriangle} tone="rose" />
                <StatCard label={`Expiring within ${days} days`} value={summary.soon} icon={CalendarClock} tone="amber" />
                <StatCard label="Value at risk (cost)" value={fmt(summary.value)} tone="violet" />
            </div>
            <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex">
                {Object.entries(VIEWS).map(([k, l]) => (
                    <button key={k} onClick={() => applyFilter(filters, 'view', k)} className={cx('rounded-lg px-4 py-2 text-sm font-semibold', filters.view === k ? 'bg-white shadow-xs' : 'text-slate-600')}>{l}</button>
                ))}
            </div>
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-3">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Medicine or batch no." />
                    <Select value={filters.branch ?? ''} onChange={(e) => applyFilter(filters, 'branch', e.target.value)} placeholder="Shop & clinic" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
                </div>
                {rows.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Medicine</th><th className="th">Batch</th><th className="th">Branch</th><th className="th">Mfg</th><th className="th">Expiry</th><th className="th text-right">Qty</th><th className="th text-right">Value</th><th className="th"></th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.data.map((b) => {
                                const dl = daysLeft(b.exp_date);
                                return (
                                    <tr key={b.id} className={dl !== null && dl < 0 ? 'bg-rose-50/40' : ''}>
                                        <td className="td"><div className="font-medium">{b.product?.name} {b.product?.potency}</div><div className="text-xs text-slate-500">{b.product?.sku}</div></td>
                                        <td className="td font-mono text-xs">{b.batch_no}</td>
                                        <td className="td text-slate-600">{b.branch?.name}</td>
                                        <td className="td text-slate-500">{b.mfg_date ? date(b.mfg_date) : '-'}</td>
                                        <td className="td">{b.exp_date ? <>{date(b.exp_date)} <Badge color={dl < 0 ? 'red' : dl <= days ? 'yellow' : 'green'}>{dl < 0 ? `expired ${-dl}d` : `${dl}d left`}</Badge></> : <span className="text-slate-400">No expiry</span>}</td>
                                        <td className="td text-right">{qty(b.quantity)}</td>
                                        <td className="td text-right">{fmt(b.quantity * (b.cost || b.product?.cost_price || 0))}</td>
                                        <td className="td text-right">
                                            {can('adjustments.create') && dl !== null && dl < 0 && (
                                                <Button size="sm" variant="ghost" className="text-rose-600" icon={Trash2} onClick={() => router.post(route('ph.batches.writeoff', b.id), { reason: 'expired' }, { preserveScroll: true })}>Write off</Button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                ) : <Empty title="No batches here" text={filters.view === 'expired' ? 'No expired stock. Well done!' : undefined} />}
                <Pagination meta={rows} />
            </Card>
        </AppLayout>
    );
}

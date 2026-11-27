import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter } from '@/Components/ui';
import { dateTime, grams, label, useCurrency, usePermissions } from '@/lib/format';

export default function OldGoldIndex({ rows, totals, filters }) {
    const fmt = useCurrency();
    const can = usePermissions();
    return (
        <AppLayout title="Old gold">
            <PageHeader title="Old gold purchase & exchange" subtitle="Every piece of old gold bought from customers or taken against new jewellery." actions={can('oldgold.create') && <Button icon={Plus} href={route('jw.oldgold.create')}>Buy old gold</Button>} />
            <div className="mb-5 grid gap-4 sm:grid-cols-3">
                <StatCard label="Entries" value={totals.count} tone="violet" />
                <StatCard label="Gross / fine weight" value={grams(totals.fine)} hint={`${grams(totals.gross)} gross`} tone="amber" />
                <StatCard label="Total value credited" value={fmt(totals.amount)} tone="green" />
            </div>
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Reference, description or customer" />
                    <Select value={filters.type ?? ''} onChange={(e) => applyFilter(filters, 'type', e.target.value)} placeholder="Purchase & exchange" options={[{ value: 'purchase', label: 'Purchases' }, { value: 'exchange', label: 'Exchanges' }]} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {rows.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Reference</th><th className="th">Date</th><th className="th">Type</th><th className="th">Customer</th><th className="th">Description</th><th className="th text-right">Gross</th><th className="th text-right">Purity</th><th className="th text-right">Fine</th><th className="th text-right">Amount</th><th className="th">Settled</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.data.map((o) => (
                                <tr key={o.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('jw.oldgold.show', o.id)} className="font-semibold text-brand-600 hover:underline">{o.reference}</Link></td>
                                    <td className="td text-slate-600">{dateTime(o.received_at)}</td>
                                    <td className="td"><Badge color={o.type === 'exchange' ? 'purple' : 'yellow'}>{label(o.type)}</Badge></td>
                                    <td className="td">{o.customer?.name ?? 'Walk-in'}</td>
                                    <td className="td text-slate-600">{o.description}{o.invoice && <Link href={route('jw.invoices.show', o.jw_invoice_id)} className="ml-1 text-xs text-brand-600">({o.invoice.invoice_no})</Link>}</td>
                                    <td className="td text-right">{grams(o.gross_weight)}</td>
                                    <td className="td text-right">{Number(o.tested_purity).toFixed(2)}%</td>
                                    <td className="td text-right font-semibold">{grams(o.fine_gold_weight)}</td>
                                    <td className="td text-right font-semibold">{fmt(o.final_amount)}</td>
                                    <td className="td">{label(o.settlement)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No old gold yet" />
                )}
                <Pagination meta={rows} />
            </Card>
        </AppLayout>
    );
}

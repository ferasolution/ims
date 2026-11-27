import { Link } from '@inertiajs/react';
import { Plus, ScanBarcode } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, StatusBadge, Table, applyFilter } from '@/Components/ui';
import { dateTime, useCurrency, usePermissions } from '@/lib/format';

export default function SalesIndex({ sales, filters, totals }) {
    const fmt = useCurrency();
    const can = usePermissions();
    return (
        <AppLayout title="Sales">
            <PageHeader
                title="Sales & invoices"
                subtitle={`${totals.count} sales · ${fmt(totals.total)} total · ${fmt(totals.total - totals.paid)} outstanding`}
                actions={
                    <>
                        {can('pos.view') && <Button variant="secondary" icon={ScanBarcode} href={route('pos')}>POS</Button>}
                        {can('sales.create') && <Button icon={Plus} href={route('sales.create')}>New invoice</Button>}
                    </>
                }
            />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-6">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Invoice # or customer" />
                    <Select value={filters.channel ?? ''} onChange={(e) => applyFilter(filters, 'channel', e.target.value)} placeholder="All channels" options={[{ value: 'pos', label: 'POS' }, { value: 'invoice', label: 'Invoice' }]} />
                    <Select value={filters.payment_status ?? ''} onChange={(e) => applyFilter(filters, 'payment_status', e.target.value)} placeholder="Any payment" options={[{ value: 'paid', label: 'Paid' }, { value: 'partial', label: 'Partial' }, { value: 'unpaid', label: 'Unpaid' }]} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {sales.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Invoice</th>
                                <th className="th">Date</th>
                                <th className="th">Customer</th>
                                <th className="th">Channel</th>
                                <th className="th">Cashier</th>
                                <th className="th text-right">Items</th>
                                <th className="th text-right">Total</th>
                                <th className="th">Payment</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {sales.data.map((s) => (
                                <tr key={s.id} className="hover:bg-slate-50/60">
                                    <td className="td">
                                        <Link href={route('sales.show', s.id)} className="font-semibold text-brand-600 hover:underline">{s.invoice_no}</Link>
                                        {s.status !== 'completed' && <div className="mt-0.5"><StatusBadge status={s.status} /></div>}
                                    </td>
                                    <td className="td text-slate-600">{dateTime(s.sale_date)}</td>
                                    <td className="td">{s.customer?.name ?? <span className="text-slate-400">Walk-in</span>}</td>
                                    <td className="td"><StatusBadge status={s.channel} /></td>
                                    <td className="td text-slate-600">{s.user?.name}</td>
                                    <td className="td text-right">{s.items_count}</td>
                                    <td className="td text-right font-semibold">{fmt(s.grand_total)}</td>
                                    <td className="td"><StatusBadge status={s.payment_status} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No sales found" />
                )}
                <Pagination meta={sales} />
            </Card>
        </AppLayout>
    );
}

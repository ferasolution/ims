import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, StatusBadge, Table, applyFilter } from '@/Components/ui';
import { date, useCurrency, usePermissions } from '@/lib/format';

export default function PurchasesIndex({ purchases, filters, suppliers }) {
    const fmt = useCurrency();
    const can = usePermissions();
    return (
        <AppLayout title="Purchases">
            <PageHeader
                title="Purchases"
                subtitle="Purchase orders and goods received from suppliers."
                actions={can('purchases.create') && <Button icon={Plus} href={route('purchases.create')}>New purchase</Button>}
            />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
                    <SearchBox value={filters.search} params={filters} placeholder="Search reference" />
                    <Select value={filters.supplier ?? ''} onChange={(e) => applyFilter(filters, 'supplier', e.target.value)} placeholder="All suppliers" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
                    <Select value={filters.status ?? ''} onChange={(e) => applyFilter(filters, 'status', e.target.value)} placeholder="Any status" options={[{ value: 'ordered', label: 'Ordered' }, { value: 'received', label: 'Received' }]} />
                    <Select value={filters.payment_status ?? ''} onChange={(e) => applyFilter(filters, 'payment_status', e.target.value)} placeholder="Any payment" options={[{ value: 'paid', label: 'Paid' }, { value: 'partial', label: 'Partial' }, { value: 'unpaid', label: 'Unpaid' }]} />
                </div>
                {purchases.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Reference</th>
                                <th className="th">Date</th>
                                <th className="th">Supplier</th>
                                <th className="th">Status</th>
                                <th className="th text-right">Items</th>
                                <th className="th text-right">Total</th>
                                <th className="th text-right">Due</th>
                                <th className="th">Payment</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {purchases.data.map((p) => (
                                <tr key={p.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('purchases.show', p.id)} className="font-semibold text-brand-600 hover:underline">{p.reference}</Link></td>
                                    <td className="td text-slate-600">{date(p.purchase_date)}</td>
                                    <td className="td">{p.supplier?.company || p.supplier?.name || '-'}</td>
                                    <td className="td"><StatusBadge status={p.status} /></td>
                                    <td className="td text-right">{p.items_count}</td>
                                    <td className="td text-right font-semibold">{fmt(p.grand_total)}</td>
                                    <td className="td text-right">{fmt(p.grand_total - p.paid_amount)}</td>
                                    <td className="td"><StatusBadge status={p.payment_status} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No purchases yet" action={can('purchases.create') && <Button icon={Plus} href={route('purchases.create')}>New purchase</Button>} />
                )}
                <Pagination meta={purchases} />
            </Card>
        </AppLayout>
    );
}

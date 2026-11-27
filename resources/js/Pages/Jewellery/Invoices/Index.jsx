import { Link } from '@inertiajs/react';
import { ScanBarcode } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, StatusBadge, Table, applyFilter } from '@/Components/ui';
import { dateTime, useCurrency, usePermissions } from '@/lib/format';

export default function JwInvoices({ invoices, filters, totals }) {
    const fmt = useCurrency();
    const can = usePermissions();
    return (
        <AppLayout title="Invoices">
            <PageHeader
                title="Sales invoices"
                subtitle={`${totals.count} invoices · ${fmt(totals.total)} sales · ${fmt(totals.old_gold)} old gold credited · ${fmt(totals.balance)} outstanding`}
                actions={can('pos.view') && <Button icon={ScanBarcode} href={route('jw.pos')}>New sale</Button>}
            />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Invoice no., customer or mobile" />
                    <Select value={filters.payment_status ?? ''} onChange={(e) => applyFilter(filters, 'payment_status', e.target.value)} placeholder="Any payment" options={[{ value: 'paid', label: 'Paid' }, { value: 'partial', label: 'Partial' }, { value: 'unpaid', label: 'Unpaid' }]} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {invoices.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Invoice</th><th className="th">Date</th><th className="th">Customer</th><th className="th text-right">Pieces</th><th className="th text-right">Total</th><th className="th text-right">Old gold</th><th className="th text-right">Balance</th><th className="th">Payment</th><th className="th">By</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {invoices.data.map((i) => (
                                <tr key={i.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('jw.invoices.show', i.id)} className="font-semibold text-brand-600 hover:underline">{i.invoice_no}</Link></td>
                                    <td className="td text-slate-600">{dateTime(i.invoice_date)}</td>
                                    <td className="td">{i.customer ? <><div>{i.customer.name}</div><div className="text-xs text-slate-500">{i.customer.phone}</div></> : <span className="text-slate-400">Walk-in</span>}</td>
                                    <td className="td text-right">{i.items_count}</td>
                                    <td className="td text-right font-semibold">{fmt(i.grand_total)}</td>
                                    <td className="td text-right text-amber-700">{Number(i.old_gold_credit) > 0 ? `-${fmt(i.old_gold_credit)}` : '-'}</td>
                                    <td className="td text-right">{Number(i.balance) > 0 ? <span className="font-semibold text-rose-600">{fmt(i.balance)}</span> : '-'}</td>
                                    <td className="td"><StatusBadge status={i.payment_status} /></td>
                                    <td className="td text-slate-500">{i.user?.name}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No invoices found" />
                )}
                <Pagination meta={invoices} />
            </Card>
        </AppLayout>
    );
}

import { Link } from '@inertiajs/react';
import AppLayout from '@/Layouts/AppLayout';
import { Card, Empty, PageHeader, Pagination, SearchBox, Table } from '@/Components/ui';
import { date, label, useCurrency } from '@/lib/format';

export default function ReturnsIndex({ returns, filters }) {
    const fmt = useCurrency();
    return (
        <AppLayout title="Returns">
            <PageHeader title="Sale returns" subtitle="Refunds issued and stock put back on the shelf. Start a return from any sale." />
            <Card padded={false}>
                <div className="border-b border-slate-100 p-4"><SearchBox className="max-w-sm" value={filters.search} params={filters} placeholder="Search return #" /></div>
                {returns.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr><th className="th">Return</th><th className="th">Date</th><th className="th">Original sale</th><th className="th">Customer</th><th className="th">Reason</th><th className="th">Refund</th><th className="th text-right">Amount</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {returns.data.map((r) => (
                                <tr key={r.id}>
                                    <td className="td font-semibold">{r.reference}</td>
                                    <td className="td text-slate-600">{date(r.return_date)}</td>
                                    <td className="td"><Link href={route('sales.show', r.sale_id)} className="text-brand-600 hover:underline">{r.sale?.invoice_no}</Link></td>
                                    <td className="td">{r.sale?.customer?.name ?? 'Walk-in'}</td>
                                    <td className="td text-slate-600">{r.reason ?? '-'}</td>
                                    <td className="td">{label(r.refund_method)}</td>
                                    <td className="td text-right font-semibold text-rose-600">-{fmt(r.total)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No returns yet" />
                )}
                <Pagination meta={returns} />
            </Card>
        </AppLayout>
    );
}

import { Plus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, Table } from '@/Components/ui';
import { date, qty, usePermissions } from '@/lib/format';

export default function AdjustmentsIndex({ adjustments, reasons }) {
    const can = usePermissions();
    return (
        <AppLayout title="Adjustments">
            <PageHeader
                title="Stock adjustments"
                subtitle="Write-offs for damage, expiry, loss and corrections after stock counts."
                actions={can('adjustments.create') && <Button icon={Plus} href={route('adjustments.create')}>New adjustment</Button>}
            />
            <Card padded={false}>
                {adjustments.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Reference</th><th className="th">Date</th><th className="th">Reason</th><th className="th">Items</th><th className="th">By</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {adjustments.data.map((a) => (
                                <tr key={a.id} className="align-top">
                                    <td className="td font-semibold">{a.reference}</td>
                                    <td className="td text-slate-600">{date(a.adjustment_date)}</td>
                                    <td className="td"><Badge color="yellow">{reasons[a.reason] ?? a.reason}</Badge></td>
                                    <td className="td">
                                        <ul className="space-y-0.5">
                                            {a.items.map((i) => (
                                                <li key={i.id} className="text-sm">
                                                    <span className={i.type === 'add' ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>{i.type === 'add' ? '+' : '-'}{qty(i.quantity)}</span> {i.product?.name}
                                                </li>
                                            ))}
                                        </ul>
                                        {a.notes && <div className="mt-1 text-xs text-slate-500">{a.notes}</div>}
                                    </td>
                                    <td className="td text-slate-600">{a.user?.name}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No adjustments yet" />
                )}
                <Pagination meta={adjustments} />
            </Card>
        </AppLayout>
    );
}

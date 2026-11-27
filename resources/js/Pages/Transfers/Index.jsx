import { Link, usePage } from '@inertiajs/react';
import { Plus, ArrowRight } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, StatusBadge, Table } from '@/Components/ui';
import { date, usePermissions } from '@/lib/format';

export default function TransfersIndex({ transfers }) {
    const can = usePermissions();
    const { tenant } = usePage().props;
    return (
        <AppLayout title="Transfers">
            <PageHeader
                title="Stock transfers"
                subtitle={`Transfers in and out of ${tenant.branch?.name}.`}
                actions={can('transfers.create') && <Button icon={Plus} href={route('transfers.create')}>New transfer</Button>}
            />
            <Card padded={false}>
                {transfers.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Reference</th><th className="th">Date</th><th className="th">Route</th><th className="th text-right">Items</th><th className="th">By</th><th className="th">Status</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {transfers.data.map((t) => {
                                const outgoing = t.from_branch_id === tenant.branch?.id;
                                return (
                                    <tr key={t.id} className="hover:bg-slate-50/60">
                                        <td className="td"><Link href={route('transfers.show', t.id)} className="font-semibold text-brand-600 hover:underline">{t.reference}</Link></td>
                                        <td className="td text-slate-600">{date(t.transfer_date)}</td>
                                        <td className="td">
                                            <span className="flex items-center gap-2">
                                                <Badge color={outgoing ? 'purple' : 'blue'}>{outgoing ? 'Out' : 'In'}</Badge>
                                                {t.from_branch?.name} <ArrowRight className="h-3.5 w-3.5 text-slate-400" /> {t.to_branch?.name}
                                            </span>
                                        </td>
                                        <td className="td text-right">{t.items_count}</td>
                                        <td className="td text-slate-600">{t.user?.name}</td>
                                        <td className="td"><StatusBadge status={t.status} /></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No transfers yet" text="Move stock between your branches to balance inventory." />
                )}
                <Pagination meta={transfers} />
            </Card>
        </AppLayout>
    );
}

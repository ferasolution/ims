import AppLayout from '@/Layouts/AppLayout';
import { Badge, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, Table, applyFilter } from '@/Components/ui';
import { dateTime, qty } from '@/lib/format';

const TYPES = {
    opening: ['Opening', 'gray'],
    purchase: ['Purchase', 'green'],
    sale: ['Sale', 'indigo'],
    sale_return: ['Sale return', 'yellow'],
    transfer_in: ['Transfer in', 'blue'],
    transfer_out: ['Transfer out', 'purple'],
    adjustment: ['Adjustment', 'red'],
};

export function MovementType({ type }) {
    const [l, c] = TYPES[type] ?? [type, 'gray'];
    return <Badge color={c}>{l}</Badge>;
}

export default function Movements({ movements, filters }) {
    return (
        <AppLayout title="Stock movements">
            <PageHeader title="Stock movements" subtitle="Every unit in and out of this branch, with who did it and why." />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Product or reference" />
                    <Select value={filters.type ?? ''} onChange={(e) => applyFilter(filters, 'type', e.target.value)} placeholder="All types" options={Object.entries(TYPES).map(([k, [l]]) => ({ value: k, label: l }))} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {movements.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Date</th>
                                <th className="th">Product</th>
                                <th className="th">Type</th>
                                <th className="th">Reference</th>
                                <th className="th text-right">Qty</th>
                                <th className="th text-right">Balance</th>
                                <th className="th">By</th>
                                <th className="th">Note</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {movements.data.map((m) => (
                                <tr key={m.id}>
                                    <td className="td text-slate-600">{dateTime(m.created_at)}</td>
                                    <td className="td">
                                        <div className="font-medium text-slate-800">{m.product?.name}</div>
                                        <div className="text-xs text-slate-500">{m.product?.sku}</div>
                                    </td>
                                    <td className="td"><MovementType type={m.type} /></td>
                                    <td className="td font-mono text-xs">{m.reference}</td>
                                    <td className={`td text-right font-semibold ${m.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{m.quantity > 0 ? '+' : ''}{qty(m.quantity)}</td>
                                    <td className="td text-right">{qty(m.balance_after)}</td>
                                    <td className="td text-slate-600">{m.user?.name ?? '-'}</td>
                                    <td className="td text-slate-500">{m.note}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No movements found" />
                )}
                <Pagination meta={movements} />
            </Card>
        </AppLayout>
    );
}

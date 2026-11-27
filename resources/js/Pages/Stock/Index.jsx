import { Link, usePage } from '@inertiajs/react';
import { Boxes, DollarSign, AlertTriangle, XCircle } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter } from '@/Components/ui';
import { qty, useCurrency, usePermissions } from '@/lib/format';

export default function StockIndex({ rows, summary, byBranch, filters, categories }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const branches = tenant.branches;

    return (
        <AppLayout title="Stock levels">
            <PageHeader
                title="Stock levels"
                subtitle={`Quantities for ${tenant.branch?.name}, with every branch side by side.`}
                actions={
                    <>
                        {can('adjustments.create') && <Button variant="secondary" href={route('adjustments.create')}>Adjust stock</Button>}
                        {can('transfers.create') && branches.length > 1 && <Button href={route('transfers.create')}>Transfer stock</Button>}
                    </>
                }
            />
            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Units on hand" value={qty(summary.units)} hint={`${summary.items} products`} icon={Boxes} tone="indigo" />
                <StatCard label="Stock value (cost)" value={fmt(summary.cost_value)} hint={`Retail value ${fmt(summary.retail_value)}`} icon={DollarSign} tone="green" />
                <StatCard label="Low stock" value={summary.low} icon={AlertTriangle} tone="amber" />
                <StatCard label="Out of stock" value={summary.out_of_stock} icon={XCircle} tone="rose" />
            </div>
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Search products" />
                    <Select value={filters.category ?? ''} onChange={(e) => applyFilter(filters, 'category', e.target.value)} placeholder="All categories" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                    <Select value={filters.stock ?? ''} onChange={(e) => applyFilter(filters, 'stock', e.target.value)} placeholder="All stock levels" options={[{ value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]} />
                </div>
                {rows.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Product</th>
                                <th className="th">Category</th>
                                <th className="th text-right">This branch</th>
                                {branches.length > 1 && branches.map((b) => <th key={b.id} className="th text-right">{b.code || b.name}</th>)}
                                <th className="th text-right">Alert at</th>
                                <th className="th text-right">Value</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.data.map((r) => {
                                const q = Number(r.quantity);
                                return (
                                    <tr key={r.id} className="hover:bg-slate-50/60">
                                        <td className="td">
                                            <Link href={route('products.show', r.id)} className="font-medium text-slate-800 hover:text-brand-600">{r.name}</Link>
                                            <div className="text-xs text-slate-500">{r.sku}</div>
                                        </td>
                                        <td className="td text-slate-600">{r.category?.name ?? '-'}</td>
                                        <td className="td text-right">
                                            <Badge color={q <= 0 ? 'red' : q <= Number(r.alert_quantity) ? 'yellow' : 'green'}>{qty(q)} {r.unit?.short_name}</Badge>
                                        </td>
                                        {branches.length > 1 && branches.map((b) => (
                                            <td key={b.id} className="td text-right text-slate-600">{qty(byBranch[r.id]?.[b.id] ?? 0)}</td>
                                        ))}
                                        <td className="td text-right text-slate-500">{qty(r.alert_quantity)}</td>
                                        <td className="td text-right font-medium">{fmt(q * r.cost_price)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No products match" />
                )}
                <Pagination meta={rows} />
            </Card>
        </AppLayout>
    );
}

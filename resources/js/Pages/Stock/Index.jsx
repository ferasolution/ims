import { Link, router, usePage } from '@inertiajs/react';
import { Boxes, DollarSign, AlertTriangle, XCircle, Pencil, Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import axios from 'axios';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter, cx } from '@/Components/ui';

/** Quantity cell: type the count and press Enter (or Tab). Saved as a stock count correction. */
function QtyCell({ productId, branchId, value, onSaved }) {
    const [v, setV] = useState(String(Number(value)));
    const [state, setState] = useState('idle'); // idle | saving | saved | error
    const save = async () => {
        if (v === '' || Number(v) === Number(value)) return;
        setState('saving');
        try {
            const { data } = await axios.post(route('stock.quick-set'), { product_id: productId, branch_id: branchId, quantity: v });
            onSaved(data.quantity);
            setState('saved');
            setTimeout(() => setState('idle'), 1500);
        } catch {
            setState('error');
        }
    };
    return (
        <div className="flex items-center justify-end gap-1">
            {state === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
            {state === 'saved' && <Check className="h-3.5 w-3.5 text-emerald-600" />}
            <input
                className={cx('w-20 rounded-md border px-2 py-1 text-right text-sm', state === 'error' ? 'border-rose-400 bg-rose-50' : 'border-slate-300')}
                inputMode="decimal" value={v} onFocus={(e) => e.target.select()}
                onChange={(e) => { setV(e.target.value.replace(/[^0-9.]/g, '')); setState('idle'); }}
                onBlur={save}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        const all = Array.from(document.querySelectorAll('input[data-qty]'));
                        const next = all[all.indexOf(e.target) + 1];
                        if (next) next.focus(); else e.target.blur();
                    }
                }}
                data-qty
            />
        </div>
    );
}
import { qty, useCurrency, usePermissions } from '@/lib/format';

export default function StockIndex({ rows, summary, byBranch, filters, categories }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant, auth } = usePage().props;
    const owner = !!auth?.user?.is_owner;
    const branches = tenant.branches;
    const quick = !!tenant.settings?.stock_quick_edit && owner; // only the owner edits stock here
    const [qtys, setQtys] = useState({});
    const qtyOf = (pid, bid) => qtys[`${pid}-${bid}`] ?? byBranch[pid]?.[bid] ?? 0;

    return (
        <AppLayout title="Stock levels">
            <PageHeader
                title="Stock levels"
                subtitle={`Quantities for ${tenant.branch?.name}, with every branch side by side.`}
                actions={
                    <>
                        {owner && (
                            <Button variant={tenant.settings?.stock_quick_edit ? 'success' : 'secondary'} icon={Pencil} onClick={() => router.post(route('stock.quick-edit'), {}, { preserveScroll: true })}>
                                Quick stock edit: {tenant.settings?.stock_quick_edit ? 'ON' : 'OFF'}
                            </Button>
                        )}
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
            {quick && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                    Quick stock edit is on: type the quantity in hand in the shop or clinic column and press <b>Enter</b> to jump to the next item. Each change is saved as a stock count adjustment. Switch it off when counting is done.
                </div>
            )}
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
                                {(branches.length > 1 || quick) && branches.map((b) => <th key={b.id} className="th text-right">{b.code || b.name}</th>)}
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
                                        {(branches.length > 1 || quick) && branches.map((b) => (
                                            <td key={b.id} className="td text-right text-slate-600">
                                                {quick
                                                    ? <QtyCell productId={r.id} branchId={b.id} value={qtyOf(r.id, b.id)} onSaved={(nq) => setQtys((m) => ({ ...m, [`${r.id}-${b.id}`]: nq }))} />
                                                    : qty(byBranch[r.id]?.[b.id] ?? 0)}
                                            </td>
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

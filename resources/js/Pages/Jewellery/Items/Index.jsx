import { Link, usePage } from '@inertiajs/react';
import { Plus, Printer, Gem, Scale, Sparkles, Package } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import RateStrip from '@/Components/RateStrip';
import { Badge, Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, StatCard, applyFilter, cx } from '@/Components/ui';
import { grams, inTola, useCurrency, usePermissions } from '@/lib/format';

export const STATUS_COLORS = { available: 'green', reserved: 'blue', repair: 'yellow', returned: 'purple', sold: 'gray' };
const STATUS_LABELS = { in_stock: 'In stock', available: 'Available', reserved: 'Reserved', repair: 'Under repair', returned: 'Returned', sold: 'Sold', all: 'All' };

export default function ItemsIndex({ items, summary, byStatus, filters, categories, karats }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const units = { tola: tenant.settings.tola_g };
    const [selected, setSelected] = useState([]);
    const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

    return (
        <AppLayout title="Jewellery stock">
            <PageHeader
                title="Jewellery stock"
                subtitle="Every piece is tracked individually with its weight, purity and price at today's rate."
                actions={
                    <>
                        <Button variant="secondary" icon={Printer} href={route('jw.items.labels', selected.length ? { ids: selected.join(',') } : {})}>{selected.length ? `Print ${selected.length} tags` : 'Print tags'}</Button>
                        {can('products.create') && <Button icon={Plus} href={route('jw.items.create')}>Add item</Button>}
                    </>
                }
            />
            <div className="mb-5"><RateStrip compact /></div>
            <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Pieces" value={summary.pieces} icon={Gem} tone="violet" />
                <StatCard label="Gross weight" value={grams(summary.gross)} hint={`${inTola(summary.gross, units)} tola`} icon={Scale} tone="sky" />
                <StatCard label="Net metal" value={grams(summary.net)} hint={`Silver ${grams(summary.silver)}`} icon={Package} tone="amber" />
                <StatCard label="Fine gold" value={grams(summary.fine)} hint={summary.cost !== null ? `Purchase value ${fmt(summary.cost)}` : `${inTola(summary.fine, units)} tola`} icon={Sparkles} tone="green" />
            </div>

            <div className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
                {Object.entries(STATUS_LABELS).map(([k, l]) => (
                    <button key={k} onClick={() => applyFilter(filters, 'status', k)} className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap', filters.status === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
                        {l}{byStatus[k] !== undefined && <span className="ml-1 text-xs text-slate-400">{byStatus[k]}</span>}
                    </button>
                ))}
            </div>

            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Item code, name, design no. or scan tag" />
                    <Select value={filters.category ?? ''} onChange={(e) => applyFilter(filters, 'category', e.target.value)} placeholder="All categories" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                    <Select value={filters.karat ?? ''} onChange={(e) => applyFilter(filters, 'karat', e.target.value)} placeholder="All karats" options={karats.map((k) => ({ value: k, label: k }))} />
                </div>
                {items.data.length ? (
                    <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {items.data.map((i) => (
                            <div key={i.id} className={cx('group relative overflow-hidden rounded-xl border bg-white transition hover:shadow-md', selected.includes(i.id) ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-slate-200')}>
                                <input type="checkbox" className="absolute top-2 left-2 z-10 h-4 w-4 rounded border-slate-300" checked={selected.includes(i.id)} onChange={() => toggle(i.id)} />
                                <Link href={route('jw.items.show', i.id)}>
                                    <div className="grid h-36 place-items-center bg-gradient-to-br from-amber-50 to-yellow-100">
                                        {i.photo ? <img src={i.photo} className="h-full w-full object-cover" alt="" /> : <Gem className="h-10 w-10 text-amber-300" />}
                                    </div>
                                    <div className="p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-xs font-semibold text-slate-500">{i.item_code}</span>
                                            <Badge color={STATUS_COLORS[i.status]}>{STATUS_LABELS[i.status]}</Badge>
                                        </div>
                                        <div className="mt-1 truncate font-medium text-slate-800">{i.name}</div>
                                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                                            <Badge color="yellow">{i.karat}</Badge> {grams(i.gross_weight)} gross · {grams(i.fine_gold_weight)} fine
                                        </div>
                                        <div className="mt-2 flex items-end justify-between">
                                            <span className="text-lg font-bold text-amber-700">{fmt(i.price)}</span>
                                            {i.purchase_cost !== null && i.purchase_cost !== undefined && <span className="text-xs text-slate-400">cost {fmt(i.purchase_cost)}</span>}
                                        </div>
                                    </div>
                                </Link>
                            </div>
                        ))}
                    </div>
                ) : (
                    <Empty title="No pieces found" action={can('products.create') && <Button icon={Plus} href={route('jw.items.create')}>Add item</Button>} />
                )}
                <Pagination meta={items} />
            </Card>
        </AppLayout>
    );
}

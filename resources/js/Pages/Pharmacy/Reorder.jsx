import { router } from '@inertiajs/react';
import { ClipboardList, MessageCircle, Printer, ShoppingCart } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, PageHeader, Select, Table } from '@/Components/ui';
import { qty, today, useCurrency, usePermissions } from '@/lib/format';
import { waLink } from '@/lib/whatsapp';

/** Order sheet: pick a company and/or category, type quantities, then WhatsApp, print or save it as a purchase order. */
function OrderBuilder({ builder, filters, categories, brands, suppliers, shop }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [f, setF] = useState({ category_id: filters.category_id ?? '', brand_id: filters.brand_id ?? '', low: filters.low ?? '' });
    const [qtys, setQtys] = useState({});
    const [supplierId, setSupplierId] = useState('');
    const [search, setSearch] = useState('');
    useEffect(() => {
        const init = {};
        (builder?.rows ?? []).forEach((r) => { if (r.suggest > 0) init[r.id] = String(r.suggest); });
        setQtys(init);
    }, [builder]);

    const load = (next) => {
        const v = { ...f, ...next };
        setF(v);
        router.get(route('ph.reorder.index'), Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== null)), { preserveState: true, preserveScroll: true, only: ['builder', 'filters'] });
    };
    const rows = useMemo(() => (builder?.rows ?? []).filter((r) => !search || `${r.name} ${r.potency ?? ''}`.toLowerCase().includes(search.toLowerCase())), [builder, search]);
    const picked = (builder?.rows ?? []).filter((r) => Number(qtys[r.id]) > 0);
    const total = picked.reduce((a, r) => a + Number(qtys[r.id]) * Number(r.cost_price || 0), 0);
    const supplier = suppliers.find((s) => String(s.id) === String(supplierId));
    const title = [brands.find((b) => String(b.id) === String(f.brand_id))?.name, categories.find((c) => String(c.id) === String(f.category_id))?.name].filter(Boolean).join(' · ');
    const message = [
        'Assalam o Alaikum,', `Order from *${shop.name}*${title ? ` (${title})` : ''}:`, '',
        ...picked.map((r, n) => `${n + 1}. ${r.name}${r.potency ? ` ${r.potency}` : ''} x ${qty(qtys[r.id])}`),
        '', 'Please confirm availability and rates. JazakAllah.',
    ].join('\n');
    const savePo = () => {
        if (!supplierId) return alert('Pick the supplier for this order first.');
        router.post(route('purchases.store'), {
            supplier_id: supplierId, purchase_date: today(), status: 'ordered', notes: `Order sheet${title ? `: ${title}` : ''}`,
            items: picked.map((r) => ({ product_id: r.id, quantity: Number(qtys[r.id]), unit_cost: Number(r.cost_price || 0) })),
        });
    };
    const print = () => {
        const w = window.open('', '_blank', 'width=800,height=900');
        const lines = picked.map((r, n) => `<tr><td>${n + 1}</td><td>${r.name}${r.potency ? ` ${r.potency}` : ''}</td><td style="text-align:right">${qty(r.stock)}</td><td style="text-align:right"><b>${qty(qtys[r.id])}</b></td></tr>`).join('');
        w.document.write(`<html><head><title>Order</title><style>body{font-family:sans-serif;padding:20px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:6px;font-size:13px;text-align:left}</style></head><body><h2>${shop.name}: Purchase order</h2><p>${title}${supplier ? ` · To: ${supplier.company || supplier.name}` : ''} · ${new Date().toLocaleDateString()}</p><table><tr><th>#</th><th>Item</th><th style="text-align:right">In stock</th><th style="text-align:right">Order</th></tr>${lines}</table></body></html>`);
        w.document.close();
        w.focus();
        w.print();
    };

    return (
        <Card title="Make an order by company / category" className="mb-6"
            actions={<span className="text-xs text-slate-500">Pick a company or category, type the quantities, then send or save.</span>}>
            <div className="grid gap-3 sm:grid-cols-4">
                <Select label="Company" value={f.brand_id} onChange={(e) => load({ brand_id: e.target.value })} options={[{ value: '', label: 'Any company' }, ...brands.map((b) => ({ value: String(b.id), label: b.name }))]} />
                <Select label="Category" value={f.category_id} onChange={(e) => load({ category_id: e.target.value })} options={[{ value: '', label: 'Any category' }, ...categories.map((c) => ({ value: String(c.id), label: c.name }))]} />
                <Select label="Show" value={f.low} onChange={(e) => load({ low: e.target.value })} options={[{ value: '', label: 'All items' }, { value: '1', label: 'Only low / out of stock' }]} />
                <Select label="Supplier (for the order)" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} options={[{ value: '', label: 'Choose supplier' }, ...suppliers.map((s) => ({ value: String(s.id), label: s.company || s.name }))]} />
            </div>
            {!builder ? (
                <p className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-600">Choose a company or a category above to see all its items with stock in hand.</p>
            ) : (
                <>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <input className="input max-w-xs" placeholder="Search in this list" value={search} onChange={(e) => setSearch(e.target.value)} />
                        <div className="text-sm text-slate-600">{builder.count} items · <b>{picked.length}</b> in order · est. <b>{fmt(total)}</b></div>
                    </div>
                    <div className="mt-3 max-h-[480px] overflow-y-auto rounded-lg border border-slate-200">
                        <Table>
                            <thead className="sticky top-0 bg-slate-50"><tr><th className="th">Item</th><th className="th text-right">In stock</th><th className="th text-right">Cost</th><th className="th text-right">Order qty</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {rows.map((r) => (
                                    <tr key={r.id} className={Number(qtys[r.id]) > 0 ? 'bg-emerald-50/50' : ''}>
                                        <td className="td">{r.name} {r.potency}<div className="text-xs text-slate-400">{r.sku}</div></td>
                                        <td className={`td text-right ${r.stock <= r.alert_quantity ? 'font-semibold text-rose-600' : ''}`}>{qty(r.stock)}</td>
                                        <td className="td text-right text-slate-500">{fmt(r.cost_price)}</td>
                                        <td className="td text-right"><input className="w-20 rounded border border-slate-300 px-2 py-1 text-right text-sm" placeholder="0" value={qtys[r.id] ?? ''} onChange={(e) => setQtys((q) => ({ ...q, [r.id]: e.target.value.replace(/[^0-9.]/g, '') }))} /></td>
                                    </tr>
                                ))}
                                {!rows.length && <tr><td colSpan={4} className="td text-slate-500">No items.</td></tr>}
                            </tbody>
                        </Table>
                    </div>
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" icon={Printer} disabled={!picked.length} onClick={print}>Print order</Button>
                        <a href={picked.length ? waLink(supplier?.phone, message, shop.country) : undefined} target="_blank" rel="noreferrer"><Button variant="success" icon={MessageCircle} disabled={!picked.length}>Send on WhatsApp</Button></a>
                        {can('purchases.create') && <Button icon={ClipboardList} disabled={!picked.length} onClick={savePo}>Save as purchase order</Button>}
                    </div>
                </>
            )}
        </Card>
    );
}

export default function Reorder({ groups, shop, builder = null, filters = {}, categories = [], brands = [], suppliers = [] }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const message = (g) => [
        `Assalam o Alaikum,`, `Order from *${shop.name}*:`, '',
        ...g.items.map((i, n) => `${n + 1}. ${i.name}${i.potency ? ` ${i.potency}` : ''} x ${qty(i.suggest)} ${i.unit?.short_name ?? ''}`),
        '', 'Please confirm availability and rates. JazakAllah.',
    ].join('\n');

    return (
        <AppLayout title="Reorder list">
            <PageHeader title="Reorder & orders" subtitle="Make an order by company or category, or use the automatic list of medicines at their reorder level." actions={can('purchases.create') && <Button icon={ShoppingCart} href={route('purchases.create')}>New purchase</Button>} />
            <OrderBuilder builder={builder} filters={filters} categories={categories} brands={brands} suppliers={suppliers} shop={shop} />
            <h3 className="mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">Automatic reorder list</h3>
            {!groups.length && <Card><Empty title="Nothing to reorder" text="All medicines are above their reorder level." /></Card>}
            <div className="space-y-6">
                {groups.map((g, gi) => (
                    <Card key={gi} title={g.supplier ? (g.supplier.company || g.supplier.name) : 'No supplier set'} padded={false}
                        actions={g.supplier?.phone && <a href={waLink(g.supplier.phone, message(g), shop.country)} target="_blank" rel="noreferrer"><Button size="sm" variant="success" icon={MessageCircle}>Order on WhatsApp</Button></a>}>
                        <Table>
                            <thead className="bg-slate-50/70"><tr><th className="th">Medicine</th><th className="th text-right">In stock</th><th className="th text-right">Reorder level</th><th className="th text-right">Suggested order</th><th className="th text-right">Est. cost</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {g.items.map((i) => (
                                    <tr key={i.id}><td className="td font-medium">{i.name} {i.potency}<div className="text-xs text-slate-500">{i.sku}</div></td><td className="td text-right text-rose-600">{qty(i.stock)}</td><td className="td text-right">{qty(i.alert_quantity)}</td><td className="td text-right font-semibold">{qty(i.suggest)} {i.unit?.short_name}</td><td className="td text-right">{fmt(i.suggest * i.cost_price)}</td></tr>
                                ))}
                            </tbody>
                        </Table>
                        <div className="border-t border-slate-100 px-5 py-3 text-right text-sm">Estimated order value: <b>{fmt(g.value)}</b></div>
                    </Card>
                ))}
            </div>
        </AppLayout>
    );
}

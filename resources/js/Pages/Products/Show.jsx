import { Pencil, Printer, Package } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Badge, Button, Card, ConfirmDelete, PageHeader, Table } from '@/Components/ui';
import { MovementType } from '@/Pages/Stock/Movements';
import { date, dateTime, qty, useCurrency, usePermissions } from '@/lib/format';

export default function ProductShow({ product, stocks, movements, sold30, batches = null }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const total = stocks.reduce((a, s) => a + Number(s.quantity), 0);

    return (
        <AppLayout title={product.name}>
            <PageHeader
                title={product.name}
                subtitle={`${product.sku}${product.category ? ` · ${product.category.name}` : ''}${product.brand ? ` · ${product.brand.name}` : ''}`}
                back={route('products.index')}
                actions={
                    <>
                        <Button variant="secondary" icon={Printer} href={route('products.labels', { ids: product.id })}>
                            Label
                        </Button>
                        {can('products.edit') && (
                            <Button icon={Pencil} href={route('products.edit', product.id)}>
                                Edit
                            </Button>
                        )}
                        {can('products.delete') && <ConfirmDelete url={route('products.destroy', product.id)} message="Products with sales or purchases will be deactivated instead of deleted." />}
                    </>
                }
            />

            <div className="grid gap-6 lg:grid-cols-3">
                <Card>
                    <div className="grid h-44 place-items-center rounded-lg bg-slate-50">
                        {product.image_url ? <img src={product.image_url} className="h-40 object-contain" alt="" /> : <Package className="h-14 w-14 text-slate-300" />}
                    </div>
                    <div className="mt-4 flex justify-center">
                        <Barcode value={product.barcode || product.sku} format={product.barcode_type} />
                    </div>
                    <dl className="mt-4 divide-y divide-slate-100 text-sm">
                        {[
                            ['Cost price', fmt(product.cost_price)],
                            ['Selling price', fmt(product.price)],
                            ['Sales tax', `${Number(product.tax_rate)}%`],
                            ['Margin', Number(product.price) ? `${(((product.price - product.cost_price) / product.price) * 100).toFixed(1)}%` : '-'],
                            ...(product.potency || product.form ? [['Potency / form', [product.potency, product.form].filter(Boolean).join(' · ')]] : []),
                            ...(product.manufacturer ? [['Manufacturer', product.manufacturer]] : []),
                            ...(product.allow_loose ? [['Loose sale', `${fmt(product.loose_price)}/${product.loose_unit} · ${qty(product.pack_size)} ${product.loose_unit} per pack`]] : []),
                            ['Unit', product.unit?.name ?? '-'],
                            ['Alert quantity', qty(product.alert_quantity)],
                            ['Status', product.is_active ? <Badge color="green">Active</Badge> : <Badge>Inactive</Badge>],
                        ].map(([k, v]) => (
                            <div key={k} className="flex justify-between py-2">
                                <dt className="text-slate-500">{k}</dt>
                                <dd className="font-medium text-slate-800">{v}</dd>
                            </div>
                        ))}
                    </dl>
                    {product.description && <p className="mt-3 text-sm text-slate-600">{product.description}</p>}
                </Card>

                <div className="space-y-6 lg:col-span-2">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Total stock</p><p className="mt-2 text-2xl font-bold">{qty(total)}</p></div>
                        <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Sold (30 days)</p><p className="mt-2 text-2xl font-bold">{qty(sold30.qty)}</p></div>
                        <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Revenue (30 days)</p><p className="mt-2 text-2xl font-bold">{fmt(sold30.revenue)}</p></div>
                    </div>

                    <Card title="Stock by branch" padded={false}>
                        <Table>
                            <thead className="bg-slate-50/70"><tr><th className="th">Branch</th><th className="th text-right">Quantity</th><th className="th text-right">Value (cost)</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {stocks.map((s) => (
                                    <tr key={s.id}>
                                        <td className="td">{s.branch?.name}</td>
                                        <td className="td text-right">
                                            <Badge color={Number(s.quantity) <= 0 ? 'red' : Number(s.quantity) <= product.alert_quantity ? 'yellow' : 'green'}>{qty(s.quantity)}</Badge>
                                        </td>
                                        <td className="td text-right">{fmt(s.quantity * product.cost_price)}</td>
                                    </tr>
                                ))}
                                {!stocks.length && <tr><td className="td text-slate-500" colSpan={3}>No stock recorded yet.</td></tr>}
                            </tbody>
                        </Table>
                    </Card>

                    {batches && (
                        <Card title="Batches (first to expire is sold first)" padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Batch</th><th className="th">Branch</th><th className="th">Mfg</th><th className="th">Expiry</th><th className="th text-right">Qty</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {batches.map((b) => {
                                        const dl = b.exp_date ? Math.round((new Date(`${String(b.exp_date).slice(0, 10)}T00:00:00`) - new Date(new Date().toDateString())) / 86400000) : null;
                                        return (
                                            <tr key={b.id}>
                                                <td className="td font-mono text-xs">{b.batch_no}</td>
                                                <td className="td">{b.branch?.name}</td>
                                                <td className="td text-slate-500">{b.mfg_date ? date(b.mfg_date) : '-'}</td>
                                                <td className="td">{b.exp_date ? <>{date(b.exp_date)} <Badge color={dl < 0 ? 'red' : dl <= 90 ? 'yellow' : 'green'}>{dl < 0 ? 'Expired' : `${dl}d`}</Badge></> : '-'}</td>
                                                <td className="td text-right font-semibold">{qty(b.quantity)}</td>
                                            </tr>
                                        );
                                    })}
                                    {!batches.length && <tr><td colSpan={5} className="td text-slate-500">No batches in stock.</td></tr>}
                                </tbody>
                            </Table>
                        </Card>
                    )}

                    <Card title="Recent stock movements" padded={false}>
                        <Table>
                            <thead className="bg-slate-50/70">
                                <tr><th className="th">Date</th><th className="th">Type</th><th className="th">Reference</th><th className="th">Branch</th><th className="th text-right">Qty</th><th className="th text-right">Balance</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {movements.map((m) => (
                                    <tr key={m.id}>
                                        <td className="td text-slate-600">{dateTime(m.created_at)}</td>
                                        <td className="td"><MovementType type={m.type} /></td>
                                        <td className="td font-mono text-xs">{m.reference}</td>
                                        <td className="td text-slate-600">{m.branch?.name}</td>
                                        <td className={`td text-right font-semibold ${m.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{m.quantity > 0 ? '+' : ''}{qty(m.quantity)}</td>
                                        <td className="td text-right">{qty(m.balance_after)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

import { Link, router } from '@inertiajs/react';
import { Plus, Download, Printer, Package } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, PageHeader, Pagination, SearchBox, Select, Table, applyFilter } from '@/Components/ui';
import { qty, useCurrency, usePermissions } from '@/lib/format';

export default function ProductsIndex({ products, filters, categories, brands }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [selected, setSelected] = useState([]);
    const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

    return (
        <AppLayout title="Products">
            <PageHeader
                title="Products"
                subtitle="Your catalog with live stock for the current branch."
                actions={
                    <>
                        <Button variant="secondary" icon={Printer} href={route('products.labels', selected.length ? { ids: selected.join(',') } : {})}>
                            {selected.length ? `Print ${selected.length} labels` : 'Print labels'}
                        </Button>
                        <Button variant="secondary" icon={Download} onClick={() => (window.location.href = route('products.export'))}>
                            Export CSV
                        </Button>
                        {can('products.create') && (
                            <Button icon={Plus} href={route('products.create')}>
                                Add product
                            </Button>
                        )}
                    </>
                }
            />

            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Search name, SKU or barcode" />
                    <Select value={filters.category ?? ''} onChange={(e) => applyFilter(filters, 'category', e.target.value)} placeholder="All categories" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                    <Select value={filters.brand ?? ''} onChange={(e) => applyFilter(filters, 'brand', e.target.value)} placeholder="All brands" options={brands.map((c) => ({ value: c.id, label: c.name }))} />
                    <Select
                        value={filters.stock ?? ''}
                        onChange={(e) => applyFilter(filters, 'stock', e.target.value)}
                        placeholder="Any stock level"
                        options={[{ value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]}
                    />
                </div>
                {products.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th w-10"></th>
                                <th className="th">Product</th>
                                <th className="th">Category</th>
                                <th className="th text-right">Cost</th>
                                <th className="th text-right">Price</th>
                                <th className="th text-right">In stock</th>
                                <th className="th">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {products.data.map((p) => {
                                const low = Number(p.stock) <= Number(p.alert_quantity);
                                return (
                                    <tr key={p.id} className="hover:bg-slate-50/60">
                                        <td className="td">
                                            <input type="checkbox" className="rounded border-slate-300" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} />
                                        </td>
                                        <td className="td">
                                            <Link href={route('products.show', p.id)} className="flex items-center gap-3">
                                                <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100">
                                                    {p.image_url ? <img src={p.image_url} className="h-full w-full object-cover" alt="" /> : <Package className="h-5 w-5 text-slate-400" />}
                                                </div>
                                                <div>
                                                    <div className="font-medium text-slate-800 hover:text-brand-600">{p.name}</div>
                                                    <div className="text-xs text-slate-500">
                                                        {p.sku} {p.brand && `· ${p.brand.name}`}
                                                    </div>
                                                </div>
                                            </Link>
                                        </td>
                                        <td className="td text-slate-600">{p.category?.name ?? '-'}</td>
                                        <td className="td text-right text-slate-600">{fmt(p.cost_price)}</td>
                                        <td className="td text-right font-semibold">{fmt(p.price)}</td>
                                        <td className="td text-right">
                                            <Badge color={Number(p.stock) <= 0 ? 'red' : low ? 'yellow' : 'green'}>
                                                {qty(p.stock)} {p.unit?.short_name}
                                            </Badge>
                                        </td>
                                        <td className="td">{p.is_active ? <Badge color="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No products found" text="Try a different search or add your first product." action={can('products.create') && <Button href={route('products.create')} icon={Plus}>Add product</Button>} />
                )}
                <Pagination meta={products} />
            </Card>
        </AppLayout>
    );
}

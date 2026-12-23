import { Link, useForm } from '@inertiajs/react';
import { Plus, Pencil } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, ConfirmDelete, Empty, Input, Modal, PageHeader, Table, cx } from '@/Components/ui';
import { usePermissions } from '@/lib/format';

const TABS = { categories: 'Categories', brands: 'Brands', units: 'Units' };

export default function CatalogIndex({ type, items }) {
    const can = usePermissions();
    const [editing, setEditing] = useState(null);
    const isUnit = type === 'units';
    const isCat = type === 'categories';
    const form = useForm({ name: '', description: '', short_name: '', discount_percent: '' });

    const open = (item) => {
        setEditing(item ?? {});
        form.clearErrors();
        form.setData({ name: item?.name ?? '', description: item?.description ?? '', short_name: item?.short_name ?? '', discount_percent: item?.discount_percent ? String(Number(item.discount_percent)) : '' });
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing?.id) form.put(route('catalog.update', { type, id: editing.id }), opts);
        else form.post(route('catalog.store', { type }), opts);
    };
    const singular = { categories: 'category', brands: 'brand', units: 'unit' }[type];

    return (
        <AppLayout title={TABS[type]}>
            <PageHeader
                title="Categories, brands & units"
                subtitle="Organise your catalog so products are easy to find at the counter."
                actions={can('products.create') && <Button icon={Plus} onClick={() => open(null)}>Add {singular}</Button>}
            />
            <div className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex">
                {Object.entries(TABS).map(([k, v]) => (
                    <Link key={k} href={route('catalog.index', { type: k })} className={cx('rounded-lg px-4 py-2 text-sm font-semibold', k === type ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
                        {v}
                    </Link>
                ))}
            </div>
            <Card padded={false}>
                {items.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Name</th>
                                <th className="th">{isUnit ? 'Short name' : 'Description'}</th>
                                {isCat && <th className="th text-right">Purchase disc.</th>}
                                <th className="th text-right">Products</th>
                                <th className="th text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {items.map((i) => (
                                <tr key={i.id}>
                                    <td className="td font-medium text-slate-800">{i.name}</td>
                                    <td className="td text-slate-600">{isUnit ? i.short_name : i.description || '-'}</td>
                                    {isCat && <td className="td text-right">{Number(i.discount_percent) > 0 ? <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{Number(i.discount_percent)}%</span> : '-'}</td>}
                                    <td className="td text-right">{i.products_count}</td>
                                    <td className="td text-right">
                                        {can('products.edit') && <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(i)}>Edit</Button>}
                                        {can('products.delete') && <ConfirmDelete url={route('catalog.destroy', { type, id: i.id })} message={`Products using this ${singular} will keep working but lose the link.`} />}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title={`No ${type} yet`} />
                )}
            </Card>

            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${singular}` : `New ${singular}`} size="sm">
                <form onSubmit={save} className="space-y-4">
                    <Input label="Name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} autoFocus />
                    {isUnit ? (
                        <Input label="Short name" value={form.data.short_name} onChange={(e) => form.setData('short_name', e.target.value)} error={form.errors.short_name} placeholder="e.g. kg" />
                    ) : (
                        <Input label="Description" value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} error={form.errors.description} />
                    )}
                    {isCat && (
                        <Input label="Purchase discount on this category (%)" value={form.data.discount_percent} onChange={(e) => form.setData('discount_percent', e.target.value.replace(/[^0-9.]/g, ''))} error={form.errors.discount_percent}
                            hint="The discount you get when buying. Cost price of every item in this category = sale price minus this %. Example: Rs 1,000 at 35% = cost Rs 650. Saving applies it to all items now, and to new items added later." />
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" loading={form.processing}>Save</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}

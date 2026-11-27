import { useForm } from '@inertiajs/react';
import { Plus, Pencil, Check } from 'lucide-react';
import { useState } from 'react';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Badge, Button, Card, ConfirmDelete, Input, Modal, PageHeader, Textarea, Toggle } from '@/Components/ui';
import { money } from '@/lib/format';

export default function Plans({ plans }) {
    const [editing, setEditing] = useState(null);
    const form = useForm({});
    const open = (p) => {
        form.clearErrors();
        form.setData({
            name: p?.name ?? '', slug: p?.slug ?? '', price_monthly: p?.price_monthly ?? '', max_branches: p?.max_branches ?? 1, max_users: p?.max_users ?? 3,
            max_products: p?.max_products ?? 1000, features: p?.features ?? [], featuresText: (p?.features ?? []).join('\n'), is_popular: p?.is_popular ?? false, is_active: p?.is_active ?? true, sort: p?.sort ?? 0,
        });
        setEditing(p ?? {});
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        form.transform((d) => ({ ...d, features: d.featuresText.split('\n').map((s) => s.trim()).filter(Boolean), is_popular: d.is_popular ? 1 : 0, is_active: d.is_active ? 1 : 0 }));
        if (editing?.id) form.put(route('platform.plans.update', editing.id), opts);
        else form.post(route('platform.plans.store'), opts);
    };

    return (
        <PlatformLayout title="Plans">
            <PageHeader title="Plans & pricing" subtitle="Shown on the public pricing page and used for store limits." actions={<Button icon={Plus} onClick={() => open(null)}>New plan</Button>} />
            <div className="grid gap-6 lg:grid-cols-3">
                {plans.map((p) => (
                    <Card key={p.id}>
                        <div className="flex items-start justify-between">
                            <div><div className="text-lg font-semibold">{p.name}</div><div className="text-3xl font-extrabold">{money(p.price_monthly)}<span className="text-sm font-normal text-slate-500">/mo</span></div></div>
                            <div className="flex flex-col items-end gap-1">{p.is_popular && <Badge color="indigo">Popular</Badge>}{!p.is_active && <Badge>Hidden</Badge>}<Badge>{p.tenants_count} stores</Badge></div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1"><Badge>{p.max_branches} branches</Badge><Badge>{p.max_users} users</Badge><Badge>{p.max_products.toLocaleString()} products</Badge></div>
                        <ul className="mt-4 space-y-1.5 text-sm text-slate-600">{(p.features || []).map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 text-emerald-500" />{f}</li>)}</ul>
                        <div className="mt-4 flex justify-end gap-1 border-t border-slate-100 pt-3">
                            <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(p)}>Edit</Button>
                            <ConfirmDelete url={route('platform.plans.destroy', p.id)} />
                        </div>
                    </Card>
                ))}
            </div>
            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit plan' : 'New plan'} size="lg">
                <form onSubmit={save} className="grid gap-4 sm:grid-cols-3">
                    <Input label="Name" value={form.data.name ?? ''} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} />
                    <Input label="Slug" value={form.data.slug ?? ''} onChange={(e) => form.setData('slug', e.target.value)} error={form.errors.slug} />
                    <Input label="Price / month (USD)" type="number" step="0.01" value={form.data.price_monthly ?? ''} onChange={(e) => form.setData('price_monthly', e.target.value)} error={form.errors.price_monthly} />
                    <Input label="Max branches" type="number" value={form.data.max_branches ?? ''} onChange={(e) => form.setData('max_branches', e.target.value)} error={form.errors.max_branches} />
                    <Input label="Max users" type="number" value={form.data.max_users ?? ''} onChange={(e) => form.setData('max_users', e.target.value)} error={form.errors.max_users} />
                    <Input label="Max products" type="number" value={form.data.max_products ?? ''} onChange={(e) => form.setData('max_products', e.target.value)} error={form.errors.max_products} />
                    <Textarea className="sm:col-span-3" label="Features (one per line)" value={form.data.featuresText ?? ''} onChange={(e) => form.setData('featuresText', e.target.value)} />
                    <Input label="Sort order" type="number" value={form.data.sort ?? 0} onChange={(e) => form.setData('sort', e.target.value)} />
                    <div className="flex items-end"><Toggle checked={!!form.data.is_popular} onChange={(v) => form.setData('is_popular', v)} label="Most popular" /></div>
                    <div className="flex items-end"><Toggle checked={!!form.data.is_active} onChange={(v) => form.setData('is_active', v)} label="Visible" /></div>
                    <div className="flex justify-end gap-2 sm:col-span-3"><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" loading={form.processing}>Save plan</Button></div>
                </form>
            </Modal>
        </PlatformLayout>
    );
}

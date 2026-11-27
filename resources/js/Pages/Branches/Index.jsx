import { useForm } from '@inertiajs/react';
import { Plus, Pencil, MapPin, Phone, Store, Lock } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, ConfirmDelete, Input, Modal, PageHeader, Toggle } from '@/Components/ui';
import { useCurrency, usePermissions } from '@/lib/format';

export default function BranchesIndex({ branches, limit }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [editing, setEditing] = useState(null);
    const form = useForm({ name: '', code: '', phone: '', email: '', address: '', is_active: true });
    const open = (b) => {
        form.clearErrors();
        form.setData({ name: b?.name ?? '', code: b?.code ?? '', phone: b?.phone ?? '', email: b?.email ?? '', address: b?.address ?? '', is_active: b?.is_active ?? true });
        setEditing(b ?? {});
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing?.id) form.put(route('branches.update', editing.id), opts);
        else form.post(route('branches.store'), opts);
    };

    return (
        <AppLayout title="Branches">
            <PageHeader
                title="Branches"
                subtitle={limit ? `${branches.length} of ${limit} locations on your plan.` : 'Your store locations and warehouses.'}
                actions={can('branches.create') && <Button icon={Plus} onClick={() => open(null)}>Add branch</Button>}
            />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {branches.map((b) => (
                    <Card key={b.id} className={b.is_locked ? 'relative overflow-hidden bg-slate-50' : ''}>
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><Store className="h-5 w-5" /></div>
                                <div>
                                    <div className="font-semibold text-slate-900">{b.name}</div>
                                    <div className="text-xs text-slate-500">Code {b.code || '-'}</div>
                                </div>
                            </div>
                            {b.is_locked ? <Badge><Lock className="mr-1 h-3 w-3" />Locked</Badge> : b.is_active ? <Badge color="green">Active</Badge> : <Badge>Inactive</Badge>}
                        </div>
                        <div className="mt-4 space-y-1 text-sm text-slate-600">
                            {b.address && <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />{b.address}</div>}
                            {b.phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" />{b.phone}</div>}
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm">
                            <div><div className="text-xs text-slate-500">Staff</div><div className="font-semibold">{b.users_count}</div></div>
                            <div><div className="text-xs text-slate-500">Stock value</div><div className="font-semibold">{fmt(b.stock_value)}</div></div>
                        </div>
                        {b.is_locked && (
                            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">This branch is locked on your current plan. Contact Fera Solution to activate it.</p>
                        )}
                        <div className="mt-3 flex justify-end gap-1">
                            {can('branches.edit') && !b.is_locked && <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(b)}>Edit</Button>}
                            {can('branches.delete') && !b.is_locked && <ConfirmDelete url={route('branches.destroy', b.id)} message="Only empty branches can be deleted. Deactivate branches that have history." />}
                        </div>
                    </Card>
                ))}
            </div>
            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit branch' : 'New branch'}>
                <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                    <Input label="Branch name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} autoFocus />
                    <Input label="Code" value={form.data.code} onChange={(e) => form.setData('code', e.target.value)} error={form.errors.code} placeholder="e.g. NYC1" />
                    <Input label="Phone" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                    <Input label="Email" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} error={form.errors.email} />
                    <Input className="sm:col-span-2" label="Address" value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} />
                    {editing?.id && <div className="sm:col-span-2"><Toggle checked={form.data.is_active} onChange={(v) => form.setData('is_active', v)} label="Active" /></div>}
                    <div className="flex justify-end gap-2 sm:col-span-2">
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" loading={form.processing}>Save</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}

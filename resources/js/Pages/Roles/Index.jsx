import { useForm } from '@inertiajs/react';
import { Plus, Pencil, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, ConfirmDelete, Input, Modal, PageHeader, Toggle } from '@/Components/ui';
import { label, usePermissions } from '@/lib/format';

const ACTIONS = ['view', 'create', 'edit', 'delete'];

export default function RolesIndex({ roles, modules }) {
    const can = usePermissions();
    const [editing, setEditing] = useState(null);
    const form = useForm({ name: '', description: '', all_branches: false, permissions: [] });

    const open = (r) => {
        form.clearErrors();
        form.setData({ name: r?.name ?? '', description: r?.description ?? '', all_branches: r?.all_branches ?? false, permissions: r?.permissions ?? ['dashboard.view'] });
        setEditing(r ?? {});
    };
    const toggle = (perm) => form.setData('permissions', form.data.permissions.includes(perm) ? form.data.permissions.filter((p) => p !== perm) : [...form.data.permissions, perm]);
    const toggleModule = (mod, actions) => {
        const perms = actions.map((a) => `${mod}.${a}`);
        const all = perms.every((p) => form.data.permissions.includes(p));
        form.setData('permissions', all ? form.data.permissions.filter((p) => !perms.includes(p)) : [...new Set([...form.data.permissions, ...perms])]);
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing?.id) form.put(route('roles.update', editing.id), opts);
        else form.post(route('roles.store'), opts);
    };
    const isAdmin = editing?.is_admin;

    return (
        <AppLayout title="Roles & permissions">
            <PageHeader title="Roles & permissions" subtitle="Control which modules each role can see and change." actions={can('roles.create') && <Button icon={Plus} onClick={() => open(null)}>New role</Button>} />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {roles.map((r) => (
                    <Card key={r.id}>
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2 font-semibold text-slate-900">
                                    {r.is_admin && <ShieldCheck className="h-4 w-4 text-brand-600" />} {r.name}
                                </div>
                                <p className="mt-1 text-sm text-slate-500">{r.description}</p>
                            </div>
                            <Badge>{r.users_count} users</Badge>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-1">
                            {r.is_admin ? (
                                <Badge color="indigo">Full access</Badge>
                            ) : (
                                Object.keys(modules).filter((m) => (r.permissions ?? []).some((p) => p.startsWith(`${m}.`))).map((m) => <Badge key={m} color="gray">{modules[m].label}</Badge>)
                            )}
                            {(r.is_admin || r.all_branches) && <Badge color="blue">All branches</Badge>}
                        </div>
                        <div className="mt-4 flex justify-end gap-1 border-t border-slate-100 pt-3">
                            {can('roles.edit') && <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(r)}>{r.is_admin ? 'Rename' : 'Edit permissions'}</Button>}
                            {can('roles.delete') && !r.is_admin && <ConfirmDelete url={route('roles.destroy', r.id)} />}
                        </div>
                    </Card>
                ))}
            </div>

            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${editing.name}` : 'New role'} size="lg">
                <form onSubmit={save}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Role name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} />
                        <Input label="Description" value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} />
                    </div>
                    {isAdmin ? (
                        <p className="mt-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">The Admin role always has full access to every module and branch.</p>
                    ) : (
                        <>
                            <div className="mt-4"><Toggle checked={form.data.all_branches} onChange={(v) => form.setData('all_branches', v)} label="Can switch between all branches" /></div>
                            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                                <table className="min-w-full divide-y divide-slate-100 text-sm">
                                    <thead className="bg-slate-50"><tr><th className="th">Module</th>{ACTIONS.map((a) => <th key={a} className="th text-center">{label(a)}</th>)}</tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {Object.entries(modules).map(([mod, def]) => (
                                            <tr key={mod}>
                                                <td className="px-4 py-2"><button type="button" className="font-medium text-slate-700 hover:text-brand-600" onClick={() => toggleModule(mod, def.actions)}>{def.label}</button></td>
                                                {ACTIONS.map((a) => (
                                                    <td key={a} className="px-4 py-2 text-center">
                                                        {def.actions.includes(a) ? (
                                                            <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={form.data.permissions.includes(`${mod}.${a}`)} onChange={() => toggle(`${mod}.${a}`)} />
                                                        ) : (
                                                            <span className="text-slate-300">-</span>
                                                        )}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <p className="mt-2 text-xs text-slate-500">Tip: click a module name to toggle all its permissions.</p>
                        </>
                    )}
                    <div className="mt-5 flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" loading={form.processing}>Save role</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}

import { useForm, usePage } from '@inertiajs/react';
import { Plus, Pencil } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, ConfirmDelete, Input, Modal, PageHeader, SearchBox, Select, Table, Toggle } from '@/Components/ui';
import { dateTime, usePermissions } from '@/lib/format';

export default function UsersIndex({ users, roles, branches, limit, filters }) {
    const can = usePermissions();
    const { auth } = usePage().props;
    const [editing, setEditing] = useState(null);
    const form = useForm({ name: '', email: '', phone: '', role_id: '', branch_id: '', password: '', is_active: true });

    const open = (u) => {
        form.clearErrors();
        form.setData({
            name: u?.name ?? '', email: u?.email ?? '', phone: u?.phone ?? '', password: '',
            role_id: u?.role_id ?? roles.find((r) => r.name === 'Staff')?.id ?? '', branch_id: u?.branch_id ?? branches[0]?.id ?? '', is_active: u?.is_active ?? true,
        });
        setEditing(u ?? {});
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing?.id) form.put(route('users.update', editing.id), opts);
        else form.post(route('users.store'), opts);
    };

    return (
        <AppLayout title="Users">
            <PageHeader
                title="Users"
                subtitle={limit ? `${users.length} of ${limit} users on your plan.` : `${users.length} users`}
                actions={can('users.create') && <Button icon={Plus} onClick={() => open(null)}>Add user</Button>}
            />
            <Card padded={false}>
                <div className="border-b border-slate-100 p-4"><SearchBox className="max-w-sm" value={filters.search} params={filters} placeholder="Search name or email" /></div>
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">User</th><th className="th">Role</th><th className="th">Branch</th><th className="th">Last login</th><th className="th">Status</th><th className="th"></th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {users.map((u) => (
                            <tr key={u.id}>
                                <td className="td">
                                    <div className="flex items-center gap-3">
                                        <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{u.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</div>
                                        <div><div className="font-medium text-slate-800">{u.name} {u.id === auth.user.id && <span className="text-xs text-slate-400">(you)</span>}</div><div className="text-xs text-slate-500">{u.email}</div></div>
                                    </div>
                                </td>
                                <td className="td"><Badge color={u.role?.is_admin ? 'indigo' : 'gray'}>{u.role?.name ?? 'No role'}</Badge></td>
                                <td className="td text-slate-600">{u.role?.is_admin ? 'All branches' : u.branch?.name}</td>
                                <td className="td text-slate-500">{u.last_login_at ? dateTime(u.last_login_at) : 'Never'}</td>
                                <td className="td">{u.is_active ? <Badge color="green">Active</Badge> : <Badge color="red">Disabled</Badge>}</td>
                                <td className="td text-right">
                                    {can('users.edit') && <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(u)}>Edit</Button>}
                                    {can('users.delete') && u.id !== auth.user.id && <ConfirmDelete url={route('users.destroy', u.id)} />}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </Card>

            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit user' : 'Add user'}>
                <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                    <Input label="Full name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} autoFocus />
                    <Input label="Phone" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} error={form.errors.phone} />
                    <Input className="sm:col-span-2" label="Email (login)" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} error={form.errors.email} />
                    <Select label="Role" value={form.data.role_id} onChange={(e) => form.setData('role_id', e.target.value)} error={form.errors.role_id} options={roles.map((r) => ({ value: r.id, label: r.name }))} />
                    <Select label="Home branch" value={form.data.branch_id} onChange={(e) => form.setData('branch_id', e.target.value)} error={form.errors.branch_id} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
                    <Input className="sm:col-span-2" label={editing?.id ? 'New password (leave empty to keep)' : 'Password'} type="password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} error={form.errors.password} />
                    <div className="sm:col-span-2"><Toggle checked={form.data.is_active} onChange={(v) => form.setData('is_active', v)} label={form.data.is_active ? 'Can sign in' : 'Disabled'} /></div>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" loading={form.processing}>Save</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}

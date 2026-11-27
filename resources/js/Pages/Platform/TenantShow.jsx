import { router, useForm } from '@inertiajs/react';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, StatusBadge, Table } from '@/Components/ui';
import { dateTime, money } from '@/lib/format';

export default function TenantShow({ tenant, users, plans, usage, branches }) {
    const form = useForm({ status: tenant.status, plan_id: tenant.plan_id ?? '', trial_ends_at: tenant.trial_ends_at?.slice(0, 10) ?? '' });
    const del = useForm({ confirm: '' });
    const [resetUser, setResetUser] = useState(null);
    const pwd = useForm({ password: '' });
    const [delOpen, setDelOpen] = useState(false);

    return (
        <PlatformLayout title={tenant.name}>
            <PageHeader title={tenant.name} subtitle={`/${tenant.slug} · ${tenant.email ?? ''} ${tenant.phone ? `· ${tenant.phone}` : ''}`} back={route('platform.tenants.index')} />
            <div className="grid gap-4 sm:grid-cols-4">
                {[['Branches', usage.branches], ['Products', usage.products], ['Sales', usage.sales], ['Sales volume', money(usage.sales_total)]].map(([l, v]) => (
                    <div key={l} className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">{l}</p><p className="mt-2 text-2xl font-bold">{v}</p></div>
                ))}
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card title="Users" padded={false} className="lg:col-span-2">
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">User</th><th className="th">Role</th><th className="th">Last login</th><th className="th"></th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {users.map((u) => (
                                <tr key={u.id}>
                                    <td className="td"><div className="font-medium">{u.name}</div><div className="text-xs text-slate-500">{u.email}</div></td>
                                    <td className="td"><Badge>{u.role?.name ?? '-'}</Badge>{!u.is_active && <Badge color="red" className="ml-1">Disabled</Badge>}</td>
                                    <td className="td text-slate-500">{u.last_login_at ? dateTime(u.last_login_at) : 'Never'}</td>
                                    <td className="td text-right"><Button variant="ghost" size="sm" icon={KeyRound} onClick={() => { pwd.reset(); setResetUser(u); }}>Reset password</Button></td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                </Card>
                <div className="space-y-6">
                    <Card title="Subscription">
                        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); form.put(route('platform.tenants.update', tenant.slug), { preserveScroll: true }); }}>
                            <div className="flex items-center justify-between text-sm"><span className="text-slate-500">Current</span><StatusBadge status={tenant.status} /></div>
                            <Select label="Status" value={form.data.status} onChange={(e) => form.setData('status', e.target.value)} options={[{ value: 'trial', label: 'Trial' }, { value: 'active', label: 'Active (paid)' }, { value: 'suspended', label: 'Suspended' }]} />
                            <Select label="Plan" value={form.data.plan_id} onChange={(e) => form.setData('plan_id', e.target.value)} placeholder="No plan" options={plans.map((p) => ({ value: p.id, label: `${p.name} (${money(p.price_monthly)})` }))} />
                            <Input label="Trial ends" type="date" value={form.data.trial_ends_at} onChange={(e) => form.setData('trial_ends_at', e.target.value)} />
                            <Button type="submit" loading={form.processing} className="w-full">Update store</Button>
                        </form>
                    </Card>
                    <Card title="Branches" padded={false}>
                        <ul className="divide-y divide-slate-100">
                            {branches.map((b) => (
                                <li key={b.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                                    <span>{b.name}</span>
                                    <Button size="sm" variant={b.is_locked ? 'soft' : 'ghost'} onClick={() => router.post(route('platform.branches.lock', b.id), {}, { preserveScroll: true })}>{b.is_locked ? 'Unlock' : 'Lock'}</Button>
                                </li>
                            ))}
                        </ul>
                    </Card>
                    <Card title="Danger zone">
                        <p className="text-sm text-slate-600">Deleting a store removes all of its products, sales and users permanently.</p>
                        <Button variant="danger" className="mt-3" onClick={() => setDelOpen(true)}>Delete store</Button>
                    </Card>
                </div>
            </div>

            <Modal open={!!resetUser} onClose={() => setResetUser(null)} title={`Reset password for ${resetUser?.name}`} size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); pwd.post(route('platform.users.password', resetUser.id), { preserveScroll: true, onSuccess: () => setResetUser(null) }); }}>
                    <Input label="New password" type="text" value={pwd.data.password} onChange={(e) => pwd.setData('password', e.target.value)} error={pwd.errors.password} autoFocus />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setResetUser(null)}>Cancel</Button><Button type="submit" loading={pwd.processing}>Reset</Button></div>
                </form>
            </Modal>
            <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Delete this store?" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); del.delete(route('platform.tenants.destroy', tenant.slug)); }}>
                    <p className="text-sm text-slate-600">Type <strong className="font-mono">{tenant.slug}</strong> to confirm.</p>
                    <Input value={del.data.confirm} onChange={(e) => del.setData('confirm', e.target.value)} error={del.errors.confirm} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDelOpen(false)}>Cancel</Button><Button variant="danger" type="submit" loading={del.processing}>Delete permanently</Button></div>
                </form>
            </Modal>
        </PlatformLayout>
    );
}

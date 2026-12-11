import { useForm } from '@inertiajs/react';
import { Plus, Pencil, HandCoins } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Table, Toggle } from '@/Components/ui';
import { date, today, useCurrency, usePermissions } from '@/lib/format';

export default function Doctors({ doctors, payouts, accounts, users, defaultShare }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [edit, setEdit] = useState(null);
    const [pay, setPay] = useState(null);
    const form = useForm({});
    const payForm = useForm({ amount: '', account_id: accounts.find((a) => a.type === 'cash')?.id ?? '', payout_date: today(), note: '' });

    const open = (d) => {
        form.clearErrors();
        form.setData({ name: d?.name ?? '', qualification: d?.qualification ?? '', phone: d?.phone ?? '', fee: d?.fee ?? 500, share_percent: d?.share_percent ?? '', user_id: d?.user_id ?? '', is_active: d?.is_active ?? true });
        setEdit(d ?? {});
    };
    const save = (e) => {
        e.preventDefault();
        const o = { preserveScroll: true, onSuccess: () => setEdit(null) };
        edit?.id ? form.put(route('ph.doctors.update', edit.id), o) : form.post(route('ph.doctors.store'), o);
    };

    return (
        <AppLayout title="Doctors">
            <PageHeader title="Doctors & payouts" subtitle={`Default doctor share ${defaultShare}% of each consultation bill (fee + medicine). Override per doctor if agreed differently.`} actions={<Button icon={Plus} onClick={() => open(null)}>Add doctor</Button>} />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {doctors.map((d) => (
                    <Card key={d.id}>
                        <div className="flex items-start justify-between">
                            <div><div className="font-semibold text-slate-900">{d.name}</div><div className="text-sm text-slate-500">{d.qualification} · {d.phone}</div></div>
                            {d.is_active ? <Badge color="green">Active</Badge> : <Badge>Inactive</Badge>}
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                            <div><div className="text-xs text-slate-500">Fee</div><div className="font-semibold">{fmt(d.fee)}</div></div>
                            <div><div className="text-xs text-slate-500">Share</div><div className="font-semibold">{d.share_percent ?? defaultShare}%</div></div>
                            <div><div className="text-xs text-slate-500">This month</div><div className="font-semibold">{fmt(d.this_month)}</div></div>
                            <div><div className="text-xs text-slate-500">Visits</div><div className="font-semibold">{d.visits}</div></div>
                            <div><div className="text-xs text-slate-500">Paid so far</div><div className="font-semibold">{fmt(d.paid)}</div></div>
                            <div><div className="text-xs text-slate-500">Payable now</div><div className={`font-bold ${d.payable > 0 ? 'text-rose-600' : ''}`}>{fmt(d.payable)}</div></div>
                        </div>
                        <div className="mt-3 flex justify-end gap-1">
                            <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(d)}>Edit</Button>
                            {can('accounts.create') && d.payable > 0 && <Button size="sm" icon={HandCoins} onClick={() => { payForm.setData({ ...payForm.data, amount: Math.round(d.payable) }); setPay(d); }}>Pay doctor</Button>}
                        </div>
                    </Card>
                ))}
            </div>
            <Card title="Recent payouts" padded={false} className="mt-6">
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Doctor</th><th className="th">From</th><th className="th">Note</th><th className="th text-right">Amount</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {payouts.map((p) => <tr key={p.id}><td className="td">{date(p.payout_date)}</td><td className="td">{p.doctor?.name}</td><td className="td">{p.account?.name}</td><td className="td text-slate-500">{p.note}</td><td className="td text-right font-semibold">{fmt(p.amount)}</td></tr>)}
                        {!payouts.length && <tr><td colSpan={5} className="td text-slate-500">No payouts yet.</td></tr>}
                    </tbody>
                </Table>
            </Card>

            <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit doctor' : 'Add doctor'}>
                <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                    <Input label="Name" value={form.data.name ?? ''} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} />
                    <Input label="Qualification" value={form.data.qualification ?? ''} onChange={(e) => form.setData('qualification', e.target.value)} />
                    <Input label="Phone" value={form.data.phone ?? ''} onChange={(e) => form.setData('phone', e.target.value)} />
                    <Input label="Consultation fee" value={form.data.fee ?? ''} onChange={(e) => form.setData('fee', e.target.value)} error={form.errors.fee} />
                    <Input label={`Share % (blank = ${defaultShare}%)`} value={form.data.share_percent ?? ''} onChange={(e) => form.setData('share_percent', e.target.value)} />
                    <Select label="Login user (optional)" value={form.data.user_id ?? ''} onChange={(e) => form.setData('user_id', e.target.value)} placeholder="None" options={users.map((u) => ({ value: u.id, label: u.name }))} />
                    {edit?.id && <div className="sm:col-span-2"><Toggle checked={!!form.data.is_active} onChange={(v) => form.setData('is_active', v)} label="Active" /></div>}
                    <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" loading={form.processing}>Save</Button></div>
                </form>
            </Modal>
            <Modal open={!!pay} onClose={() => setPay(null)} title={`Pay ${pay?.name}`} size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); payForm.post(route('ph.doctors.payout', pay.id), { preserveScroll: true, onSuccess: () => setPay(null) }); }}>
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">Payable: <b>{fmt(pay?.payable)}</b></p>
                    <Input label="Amount" value={payForm.data.amount} onChange={(e) => payForm.setData('amount', e.target.value)} error={payForm.errors.amount} />
                    <Select label="Pay from" value={payForm.data.account_id} onChange={(e) => payForm.setData('account_id', e.target.value)} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
                    <Input label="Date" type="date" value={payForm.data.payout_date} onChange={(e) => payForm.setData('payout_date', e.target.value)} />
                    <Input label="Note" value={payForm.data.note} onChange={(e) => payForm.setData('note', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPay(null)}>Cancel</Button><Button type="submit" loading={payForm.processing}>Save payout</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

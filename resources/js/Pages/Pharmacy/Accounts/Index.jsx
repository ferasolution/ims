import { Link, useForm } from '@inertiajs/react';
import { Plus, ArrowLeftRight, Landmark, Banknote, Smartphone } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Table } from '@/Components/ui';
import { dateTime, label, useCurrency, usePermissions } from '@/lib/format';

const ICON = { cash: Banknote, bank: Landmark, wallet: Smartphone };

export default function Accounts({ accounts, recent }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [add, setAdd] = useState(false);
    const [move, setMove] = useState(false);
    const a = useForm({ name: '', type: 'bank', account_no: '', opening_balance: '' });
    const t = useForm({ from_account_id: accounts[0]?.id ?? '', to_account_id: accounts[1]?.id ?? '', amount: '', note: '' });
    const total = accounts.reduce((s, x) => s + Number(x.balance), 0);

    return (
        <AppLayout title="Cash & bank">
            <PageHeader title="Cash & bank" subtitle={`Total money in all accounts: ${fmt(total)}`} actions={can('accounts.create') && <><Button variant="secondary" icon={ArrowLeftRight} onClick={() => setMove(true)}>Move money</Button><Button icon={Plus} onClick={() => setAdd(true)}>Add account</Button></>} />
            <div className="grid gap-4 md:grid-cols-3">
                {accounts.map((x) => {
                    const I = ICON[x.type] ?? Landmark;
                    return (
                        <Link key={x.id} href={route('ph.accounts.show', x.id)} className="card block p-5 transition hover:shadow-md">
                            <div className="flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><I className="h-5 w-5 text-brand-600" /> {x.name}</div><Badge>{label(x.type)}</Badge></div>
                            {x.account_no && <div className="mt-1 text-xs text-slate-500">{x.account_no}</div>}
                            <div className="mt-4 text-3xl font-bold text-slate-900">{fmt(x.balance)}</div>
                            <div className="mt-2 flex gap-4 text-xs"><span className="text-emerald-600">Today in {fmt(x.today_in)}</span><span className="text-rose-600">Today out {fmt(x.today_out)}</span></div>
                        </Link>
                    );
                })}
            </div>
            <Card title="Latest entries" padded={false} className="mt-6">
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Account</th><th className="th">Type</th><th className="th">Reference</th><th className="th">Note</th><th className="th text-right">In</th><th className="th text-right">Out</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {recent.map((e) => (
                            <tr key={e.id}><td className="td text-slate-600">{dateTime(e.entry_date)}</td><td className="td">{e.account?.name}</td><td className="td"><Badge color={e.amount_in > 0 ? 'green' : 'red'}>{label(e.type)}</Badge></td><td className="td font-mono text-xs">{e.reference}</td><td className="td text-slate-500">{e.note}</td><td className="td text-right text-emerald-700">{e.amount_in > 0 ? fmt(e.amount_in) : ''}</td><td className="td text-right text-rose-600">{e.amount_out > 0 ? fmt(e.amount_out) : ''}</td></tr>
                        ))}
                    </tbody>
                </Table>
            </Card>
            <Modal open={add} onClose={() => setAdd(false)} title="Add account" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); a.post(route('ph.accounts.store'), { onSuccess: () => setAdd(false) }); }}>
                    <Input label="Name" value={a.data.name} onChange={(e) => a.setData('name', e.target.value)} error={a.errors.name} placeholder="e.g. HBL Current Account" />
                    <Select label="Type" value={a.data.type} onChange={(e) => a.setData('type', e.target.value)} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'wallet', label: 'Mobile wallet' }]} />
                    <Input label="Account no." value={a.data.account_no} onChange={(e) => a.setData('account_no', e.target.value)} />
                    <Input label="Opening balance" value={a.data.opening_balance} onChange={(e) => a.setData('opening_balance', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setAdd(false)}>Cancel</Button><Button type="submit" loading={a.processing}>Save</Button></div>
                </form>
            </Modal>
            <Modal open={move} onClose={() => setMove(false)} title="Move money between accounts" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); t.post(route('ph.accounts.transfer'), { onSuccess: () => setMove(false) }); }}>
                    <Select label="From" value={t.data.from_account_id} onChange={(e) => t.setData('from_account_id', e.target.value)} options={accounts.map((x) => ({ value: x.id, label: `${x.name} (${fmt(x.balance)})` }))} />
                    <Select label="To" value={t.data.to_account_id} onChange={(e) => t.setData('to_account_id', e.target.value)} options={accounts.map((x) => ({ value: x.id, label: x.name }))} error={t.errors.to_account_id} />
                    <Input label="Amount" value={t.data.amount} onChange={(e) => t.setData('amount', e.target.value)} error={t.errors.amount} />
                    <Input label="Note" value={t.data.note} onChange={(e) => t.setData('note', e.target.value)} placeholder="e.g. Cash deposited in bank" />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setMove(false)}>Cancel</Button><Button type="submit" loading={t.processing}>Move</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

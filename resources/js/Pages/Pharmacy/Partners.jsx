import { router, useForm, usePage } from '@inertiajs/react';
import { Plus, Trash2, HandCoins } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Input, Modal, PageHeader, Select, Table } from '@/Components/ui';
import { date, label, today, useCurrency, usePermissions } from '@/lib/format';

export default function Partners({ partners, drawings, accounts }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const owner = !!usePage().props.auth?.user?.is_owner;
    const [rows, setRows] = useState(partners.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.name, role: p.role, share_percent: p.share_percent, phone: p.phone ?? '', agreement: p.agreement ?? '' })));
    const [errors, setErrors] = useState(null);
    const [draw, setDraw] = useState(false);
    const d = useForm({ partner_id: partners[0]?.id ?? '', account_id: accounts[0]?.id ?? '', amount: '', drawing_date: today(), note: '' });
    const sum = rows.reduce((s, r) => s + Number(r.share_percent || 0), 0);

    return (
        <AppLayout title="Owner & partners">
            <PageHeader title="Owner & partners" subtitle="Net profit is split by these shares in the combined monthly report. Individual owner = one row at 100%." actions={can('accounts.create') && <Button icon={HandCoins} onClick={() => setDraw(true)}>Record drawing</Button>} />
            <div className="grid gap-6 lg:grid-cols-3">
                <Card title="Profit sharing" className="lg:col-span-2">
                    <div className="space-y-2">
                        {rows.map((r, i) => (
                            <div key={i} className="grid grid-cols-12 gap-2">
                                <input className="input col-span-4" value={r.name} placeholder="Name" onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
                                <select className="input col-span-3" value={r.role} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)))}>
                                    {['owner', 'partner', 'investor', 'promoter', 'lender'].map((o) => <option key={o} value={o}>{label(o)}</option>)}
                                </select>
                                <div className="relative col-span-2"><input className="input pr-6" value={r.share_percent} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, share_percent: e.target.value } : x)))} /><span className="absolute top-2 right-2 text-sm text-slate-400">%</span></div>
                                <input className="input col-span-2" value={r.agreement} placeholder="Agreement note" onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, agreement: e.target.value } : x)))} />
                                <button className="col-span-1" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4 text-slate-400" /></button>
                            </div>
                        ))}
                    </div>
                    <div className={`mt-3 text-sm font-semibold ${Math.abs(sum - 100) > 0.001 ? 'text-rose-600' : 'text-emerald-600'}`}>Total {sum}% {Math.abs(sum - 100) > 0.001 && '(must be 100%)'}</div>
                    {errors && <p className="mt-2 text-sm text-rose-600">{errors}</p>}
                    {can('settings.edit') && (
                        <div className="mt-4 flex justify-between">
                            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setRows([...rows, { name: '', role: 'partner', share_percent: 0, phone: '', agreement: '' }])}>Add partner</Button>
                            <Button onClick={() => router.post(route('ph.partners.save'), { partners: rows }, { preserveScroll: true, onError: (e) => setErrors(Object.values(e).join(' ')), onSuccess: () => setErrors(null) })}>Save shares</Button>
                        </div>
                    )}
                </Card>
                <Card title="Drawings">
                    {partners.filter((p) => p.is_active).map((p) => (
                        <div key={p.id} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0"><span>{p.name}</span><span className="text-right"><b>{fmt(p.drawn_month)}</b> this month<div className="text-xs text-slate-500">{fmt(p.drawn_total)} total</div></span></div>
                    ))}
                </Card>
            </div>
            <Card title="Drawing history" padded={false} className="mt-6">
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Partner</th><th className="th">From</th><th className="th">Note</th><th className="th text-right">Amount</th>{owner && <th className="th" />}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {drawings.map((x) => <tr key={x.id}><td className="td">{date(x.drawing_date)}</td><td className="td">{x.partner?.name}</td><td className="td">{x.account?.name}</td><td className="td text-slate-500">{x.note}</td><td className="td text-right font-semibold">{fmt(x.amount)}</td>{owner && <td className="td text-right"><button type="button" title="Remove this drawing" className="text-slate-400 hover:text-rose-600" onClick={() => confirm(`Remove drawing of ${fmt(x.amount)} for ${x.partner?.name}? The money goes back to ${x.account?.name}.`) && router.delete(route('ph.correct.drawing', x.id), { preserveScroll: true })}><Trash2 className="h-4 w-4" /></button></td>}</tr>)}
                        {!drawings.length && <tr><td colSpan={6} className="td text-slate-500">No drawings yet.</td></tr>}
                    </tbody>
                </Table>
            </Card>
            <Modal open={draw} onClose={() => setDraw(false)} title="Record drawing" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); d.post(route('ph.drawings.store'), { preserveScroll: true, onSuccess: () => setDraw(false) }); }}>
                    <Select label="Partner" value={d.data.partner_id} onChange={(e) => d.setData('partner_id', e.target.value)} options={partners.filter((p) => p.is_active).map((p) => ({ value: p.id, label: p.name }))} />
                    <Select label="Taken from" value={d.data.account_id} onChange={(e) => d.setData('account_id', e.target.value)} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
                    <Input label="Amount" value={d.data.amount} onChange={(e) => d.setData('amount', e.target.value)} error={d.errors.amount} />
                    <Input label="Date" type="date" value={d.data.drawing_date} onChange={(e) => d.setData('drawing_date', e.target.value)} />
                    <Input label="Note" value={d.data.note} onChange={(e) => d.setData('note', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDraw(false)}>Cancel</Button><Button type="submit" loading={d.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

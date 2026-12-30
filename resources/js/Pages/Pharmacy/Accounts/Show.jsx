import { router, useForm, usePage } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Table } from '@/Components/ui';
import { dateTime, label, useCurrency, usePermissions } from '@/lib/format';

export default function AccountShow({ account, rows, opening, closing, filters }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const owner = !!usePage().props.auth?.user?.is_owner;
    const manual = (e) => ['adjustment', 'transfer_in', 'transfer_out'].includes(e.type);
    const remove = (e) => confirm(`Remove this ${label(e.type)} of ${fmt(e.amount_in || e.amount_out)}?${e.type.startsWith('transfer') ? ' Both sides of the transfer are removed.' : ''}`) && router.delete(route('ph.correct.entry', e.id), { preserveScroll: true });
    const [range, setRange] = useState(filters);
    const [adj, setAdj] = useState(false);
    const f = useForm({ direction: 'in', amount: '', note: '' });
    return (
        <AppLayout title={account.name}>
            <PageHeader title={account.name} subtitle={`${label(account.type)}${account.account_no ? ` · ${account.account_no}` : ''}`} back={route('ph.accounts.index')} actions={can('accounts.create') && <Button variant="secondary" onClick={() => setAdj(true)}>Manual entry</Button>} />
            <Card className="mb-6">
                <div className="flex flex-wrap items-end gap-3">
                    <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
                    <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
                    <Button onClick={() => router.get(route('ph.accounts.show', account.id), range, { preserveState: true })}>Apply</Button>
                    <div className="ml-auto flex gap-6 text-sm"><div>Opening <b>{fmt(opening)}</b></div><div>Closing <b>{fmt(closing)}</b></div></div>
                </div>
            </Card>
            <Card padded={false}>
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Type</th><th className="th">Reference</th><th className="th">Note</th><th className="th">By</th><th className="th text-right">In</th><th className="th text-right">Out</th><th className="th text-right">Balance</th>{owner && <th className="th" />}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.map((e) => (
                            <tr key={e.id}><td className="td text-slate-600">{dateTime(e.entry_date)}</td><td className="td"><Badge color={e.amount_in > 0 ? 'green' : 'red'}>{label(e.type)}</Badge></td><td className="td font-mono text-xs">{e.reference}</td><td className="td text-slate-500">{e.note}</td><td className="td text-slate-500">{e.user?.name}</td><td className="td text-right text-emerald-700">{e.amount_in > 0 ? fmt(e.amount_in) : ''}</td><td className="td text-right text-rose-600">{e.amount_out > 0 ? fmt(e.amount_out) : ''}</td><td className="td text-right font-semibold">{fmt(e.running)}</td>{owner && <td className="td text-right">{manual(e) && <button type="button" title="Remove this entry" className="text-slate-400 hover:text-rose-600" onClick={() => remove(e)}><Trash2 className="h-4 w-4" /></button>}</td>}</tr>
                        ))}
                        {!rows.length && <tr><td colSpan={9} className="td text-slate-500">No entries in this period.</td></tr>}
                    </tbody>
                </Table>
            </Card>
            <Modal open={adj} onClose={() => setAdj(false)} title="Manual entry" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); f.post(route('ph.accounts.adjust', account.id), { preserveScroll: true, onSuccess: () => setAdj(false) }); }}>
                    <Select label="Direction" value={f.data.direction} onChange={(e) => f.setData('direction', e.target.value)} options={[{ value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]} />
                    <Input label="Amount" value={f.data.amount} onChange={(e) => f.setData('amount', e.target.value)} error={f.errors.amount} />
                    <Input label="Reason (saved in activity log)" value={f.data.note} onChange={(e) => f.setData('note', e.target.value)} error={f.errors.note} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setAdj(false)}>Cancel</Button><Button type="submit" loading={f.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

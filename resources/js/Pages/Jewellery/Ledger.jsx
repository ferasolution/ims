import { Link, useForm } from '@inertiajs/react';
import { Wallet, Phone, MapPin } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, StatusBadge, Table } from '@/Components/ui';
import { dateTime, grams, label, useCurrency, usePermissions } from '@/lib/format';

export default function Ledger({ customer, rows, balance, invoices, oldGold }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [open, setOpen] = useState(false);
    const form = useForm({ amount: Number(balance) > 0 ? balance : '', method: 'cash', note: '' });
    const bal = Number(balance);

    return (
        <AppLayout title={`${customer.name} ledger`}>
            <PageHeader
                title={customer.name}
                subtitle={<span className="flex flex-wrap gap-4">{customer.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{customer.phone}</span>}{customer.address && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{customer.address}</span>}</span>}
                back={route('customers.index')}
                actions={can('sales.edit') && <Button icon={Wallet} onClick={() => setOpen(true)}>Receive payment</Button>}
            />
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <div className={`card p-5 ${bal > 0 ? 'ring-2 ring-rose-200' : bal < 0 ? 'ring-2 ring-emerald-200' : ''}`}>
                    <p className="text-xs font-semibold text-slate-500 uppercase">{bal > 0 ? 'Customer owes' : bal < 0 ? 'Credit with shop' : 'Balance'}</p>
                    <p className={`mt-2 text-2xl font-bold ${bal > 0 ? 'text-rose-600' : bal < 0 ? 'text-emerald-600' : ''}`}>{fmt(Math.abs(bal))}</p>
                </div>
                <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Invoices</p><p className="mt-2 text-2xl font-bold">{invoices.length}</p></div>
                <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Old gold entries</p><p className="mt-2 text-2xl font-bold">{oldGold.length}</p></div>
            </div>

            <Card title="Ledger" padded={false}>
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Type</th><th className="th">Reference</th><th className="th">Note</th><th className="th text-right">Debit</th><th className="th text-right">Credit</th><th className="th text-right">Balance</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.map((r) => (
                            <tr key={r.id}>
                                <td className="td text-slate-600">{dateTime(r.entry_date)}</td>
                                <td className="td"><Badge color={r.debit > 0 ? 'red' : 'green'}>{label(r.type)}</Badge></td>
                                <td className="td font-mono text-xs">{r.reference}</td>
                                <td className="td text-slate-500">{r.note}</td>
                                <td className="td text-right">{Number(r.debit) > 0 ? fmt(r.debit) : ''}</td>
                                <td className="td text-right">{Number(r.credit) > 0 ? fmt(r.credit) : ''}</td>
                                <td className="td text-right font-semibold">{Number(r.running) < 0 ? `${fmt(-r.running)} Cr` : fmt(r.running)}</td>
                            </tr>
                        ))}
                        {!rows.length && <tr><td colSpan={7} className="td text-slate-500">No entries yet.</td></tr>}
                    </tbody>
                </Table>
            </Card>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <Card title="Purchase history" padded={false}>
                    <ul className="divide-y divide-slate-100">
                        {invoices.map((i) => (
                            <li key={i.id}><Link href={route('jw.invoices.show', i.id)} className="flex justify-between px-5 py-3 text-sm hover:bg-slate-50"><span><span className="font-semibold">{i.invoice_no}</span> <span className="text-slate-500">{dateTime(i.invoice_date)}</span></span><span className="flex items-center gap-2">{fmt(i.grand_total)} <StatusBadge status={i.payment_status} /></span></Link></li>
                        ))}
                        {!invoices.length && <li className="px-5 py-3 text-sm text-slate-500">No purchases yet.</li>}
                    </ul>
                </Card>
                <Card title="Old gold & exchange" padded={false}>
                    <ul className="divide-y divide-slate-100">
                        {oldGold.map((o) => (
                            <li key={o.id}><Link href={route('jw.oldgold.show', o.id)} className="flex justify-between px-5 py-3 text-sm hover:bg-slate-50"><span><span className="font-semibold">{o.reference}</span> <span className="text-slate-500">{label(o.type)} · {grams(o.fine_gold_weight)} fine</span></span><span>{fmt(o.final_amount)}</span></Link></li>
                        ))}
                        {!oldGold.length && <li className="px-5 py-3 text-sm text-slate-500">None.</li>}
                    </ul>
                </Card>
            </div>

            <Modal open={open} onClose={() => setOpen(false)} title="Receive payment on account" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); form.post(route('jw.ledger.receipt', customer.id), { preserveScroll: true, onSuccess: () => setOpen(false) }); }}>
                    <Input label="Amount" value={form.data.amount} onChange={(e) => form.setData('amount', e.target.value)} error={form.errors.amount} />
                    <Select label="Method" value={form.data.method} onChange={(e) => form.setData('method', e.target.value)} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank transfer' }, { value: 'card', label: 'Card' }, { value: 'mobile', label: 'JazzCash / Easypaisa' }, { value: 'cheque', label: 'Cheque' }]} />
                    <Input label="Note" value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={form.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

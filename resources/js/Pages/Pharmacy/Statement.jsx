import { Link, router, usePage } from '@inertiajs/react';
import { Printer, Undo2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Table } from '@/Components/ui';
import { dateTime, useCurrency, usePermissions } from '@/lib/format';

export default function Statement({ kind, party, rows, balance, oldest, accounts = [] }) {
    const [pay, setPay] = useState(false);
    const can = usePermissions();
    const owner = !!usePage().props.auth?.user?.is_owner;
    const undo = (r) => {
        if (confirm(`Remove this payment of ${fmt(r.debit || r.credit)}? The balance and cash/bank book will go back as before.`)) {
            router.delete(route('ph.correct.payment', r.pay_id), { preserveScroll: true });
        }
    };
    const canPay = can(kind === 'customer' ? 'sales.create' : 'purchases.create');
    const f = useForm({ amount: '', method: 'cash', paid_on: new Date().toISOString().slice(0, 10), note: '' });
    const fmt = useCurrency();
    const customer = kind === 'customer';
    return (
        <AppLayout title={`${party.company || party.name} ledger`}>
            <div className="no-print">
                <PageHeader title={party.company || party.name} subtitle={`${customer ? 'Customer' : 'Supplier'} ledger${party.code ? ` · ${party.code}` : ''}${party.phone ? ` · ${party.phone}` : ''}`}
                    back={route(customer ? 'customers.index' : 'suppliers.index')} actions={<>
                        {canPay && <Button icon={Wallet} onClick={() => { f.reset('amount', 'note'); setPay(true); }}>{customer ? 'Receive payment' : 'Pay supplier'}</Button>}
                        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
                    </>} />
            </div>
            <div className="print-area">
                <div className="mb-6 grid gap-4 sm:grid-cols-2">
                    <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">{customer ? 'Customer owes' : 'We owe supplier'}</p><p className={`mt-2 text-2xl font-bold ${balance > 0 ? 'text-rose-600' : ''}`}>{fmt(balance)}</p></div>
                    <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Oldest unpaid bill</p><p className="mt-2 text-2xl font-bold">{oldest ?? 0} days</p></div>
                </div>
                <Card padded={false}>
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Entry</th><th className="th">Reference</th><th className="th text-right">Debit</th><th className="th text-right">Credit</th><th className="th text-right">Balance</th><th className="th">Days</th>{owner && <th className="th no-print" />}</tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((r, i) => (
                                <tr key={i}>
                                    <td className="td text-slate-600">{dateTime(r.date)}</td>
                                    <td className="td">{r.type}</td>
                                    <td className="td">{r.id ? <Link href={route(customer ? 'sales.show' : 'purchases.show', r.id)} className="text-brand-600 hover:underline">{r.ref}</Link> : r.ref}</td>
                                    <td className="td text-right">{r.debit > 0 ? fmt(r.debit) : ''}</td>
                                    <td className="td text-right">{r.credit > 0 ? fmt(r.credit) : ''}</td>
                                    <td className="td text-right font-semibold">{fmt(r.running)}</td>
                                    <td className="td">{r.days !== null && r.days !== undefined && <Badge color={r.days > 60 ? 'red' : r.days > 30 ? 'yellow' : 'gray'}>{r.days}d unpaid</Badge>}</td>
                                    {owner && <td className="td no-print text-right">{r.pay_id && <button type="button" title="Undo this payment" onClick={() => undo(r)} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"><Undo2 className="h-3.5 w-3.5" /> Undo</button>}</td>}
                                </tr>
                            ))}
                            {!rows.length && <tr><td colSpan={8} className="td text-slate-500">No transactions yet.</td></tr>}
                        </tbody>
                    </Table>
                </Card>
            </div>
            <Modal open={pay} onClose={() => setPay(false)} title={customer ? 'Receive payment' : 'Pay supplier'} size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); f.post(route(customer ? 'ph.statement.customer.pay' : 'ph.statement.supplier.pay', party.id), { preserveScroll: true, onSuccess: () => setPay(false) }); }}>
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">{customer ? 'Customer owes' : 'We owe'}: <b>{fmt(balance)}</b>. The payment reduces the whole balance, oldest first (opening balance, then old bills).</p>
                    <Input label="Amount" value={f.data.amount} onChange={(e) => f.setData('amount', e.target.value.replace(/[^0-9.]/g, ''))} error={f.errors.amount} autoFocus />
                    <div className="grid grid-cols-2 gap-3">
                        <Select label="Method" value={f.data.method} onChange={(e) => f.setData('method', e.target.value)} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'mobile', label: 'Wallet payment' }, { value: 'check', label: 'Cheque' }]} />
                        <Input label="Date" type="date" value={f.data.paid_on} onChange={(e) => f.setData('paid_on', e.target.value)} error={f.errors.paid_on} />
                    </div>
                    <Input label="Note" value={f.data.note} onChange={(e) => f.setData('note', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPay(false)}>Cancel</Button><Button type="submit" loading={f.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

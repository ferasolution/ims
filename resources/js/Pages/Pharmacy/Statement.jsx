import { Link } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, PageHeader, Table } from '@/Components/ui';
import { dateTime, useCurrency } from '@/lib/format';

export default function Statement({ kind, party, rows, balance, oldest }) {
    const fmt = useCurrency();
    const customer = kind === 'customer';
    return (
        <AppLayout title={`${party.company || party.name} ledger`}>
            <div className="no-print">
                <PageHeader title={party.company || party.name} subtitle={`${customer ? 'Customer' : 'Supplier'} ledger${party.code ? ` · ${party.code}` : ''}${party.phone ? ` · ${party.phone}` : ''}`}
                    back={route(customer ? 'customers.index' : 'suppliers.index')} actions={<Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>} />
            </div>
            <div className="print-area">
                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                    <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">{customer ? 'Customer owes' : 'We owe supplier'}</p><p className={`mt-2 text-2xl font-bold ${balance > 0 ? 'text-rose-600' : ''}`}>{fmt(balance)}</p></div>
                    <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Oldest unpaid bill</p><p className="mt-2 text-2xl font-bold">{oldest ?? 0} days</p></div>
                    {customer && <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Discount</p><p className="mt-2 text-2xl font-bold">{Number(party.discount_percent || 0)}%</p></div>}
                </div>
                <Card padded={false}>
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Entry</th><th className="th">Reference</th><th className="th text-right">Debit</th><th className="th text-right">Credit</th><th className="th text-right">Balance</th><th className="th">Days</th></tr></thead>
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
                                </tr>
                            ))}
                            {!rows.length && <tr><td colSpan={7} className="td text-slate-500">No transactions yet.</td></tr>}
                        </tbody>
                    </Table>
                </Card>
            </div>
        </AppLayout>
    );
}

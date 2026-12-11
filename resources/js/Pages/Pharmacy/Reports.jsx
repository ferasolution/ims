import { Link, router } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, Input, PageHeader, Table, cx } from '@/Components/ui';
import { date, dateTime, label, qty, useCurrency } from '@/lib/format';

function PL({ data, fmt }) {
    return (
        <Card padded={false}>
            <Table>
                <tbody className="divide-y divide-slate-100">
                    {data.rows.map((r) => (
                        <tr key={r.line} className={r.strong ? 'bg-slate-50 font-bold' : ''}>
                            <td className="td">{r.line}</td>
                            <td className={cx('td text-right', r.amount < 0 && 'text-rose-600')}>{fmt(r.amount)}</td>
                        </tr>
                    ))}
                </tbody>
            </Table>
        </Card>
    );
}

function Stat({ l, v }) {
    return <div className="card p-5"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{l}</p><p className="mt-2 text-2xl font-bold text-slate-900">{v}</p></div>;
}

export default function PharmacyReports({ type, types, data, filters }) {
    const fmt = useCurrency();
    const [f, setF] = useState(filters);
    const apply = (next = f) => router.get(route('ph.reports.index', { type }), next, { preserveState: true, preserveScroll: true });
    const dated = ['combined', 'shop', 'clinic'].includes(type);

    return (
        <AppLayout title={types[type]}>
            <div className="no-print">
                <PageHeader title="Reports" subtitle="Shop, clinic and combined profit with fixed expenses deducted automatically." actions={<Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>} />
                <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
                    {Object.entries(types).map(([k, v]) => (
                        <Link key={k} href={route('ph.reports.index', { type: k })} className={cx('rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap', k === type ? 'bg-white shadow-xs' : 'text-slate-600')}>{v}</Link>
                    ))}
                    <Link href={route('reports.index', { type: 'products' })} className="rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap text-slate-600">Best sellers & more</Link>
                </div>
                {(dated || type === 'daybook' || type === 'expiry') && (
                    <Card className="mb-6">
                        <div className="flex flex-wrap items-end gap-3">
                            {dated && <><Input label="From" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /><Input label="To" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></>}
                            {type === 'daybook' && <Input label="Day" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />}
                            {type === 'expiry' && <Input label="Expiring within (days)" type="number" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />}
                            <Button onClick={() => apply()}>Apply</Button>
                            {dated && (
                                <div className="flex gap-1">
                                    {[['This month', 0], ['Last month', 1]].map(([l, back]) => (
                                        <button key={l} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100" onClick={() => {
                                            const d = new Date(); d.setMonth(d.getMonth() - back, 1);
                                            const end = back ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : new Date();
                                            const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
                                            const next = { ...f, from: iso(d), to: iso(end) }; setF(next); apply(next);
                                        }}>{l}</button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Card>
                )}
            </div>

            <div className="print-area space-y-6">
                <h2 className="hidden text-xl font-bold print:block">{types[type]} {dated && `${filters.from} to ${filters.to}`}</h2>

                {type === 'combined' && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <Stat l="Shop net profit" v={fmt(data.summary.shop)} /><Stat l="Clinic net" v={fmt(data.summary.clinic)} />
                            <Stat l="Combined net profit" v={fmt(data.summary.net)} /><Stat l="Drawings" v={fmt(data.summary.drawings)} />
                        </div>
                        <div className="grid gap-6 lg:grid-cols-2">
                            <PL data={data} fmt={fmt} />
                            <Card title="Profit share" padded={false}>
                                <Table>
                                    <thead className="bg-slate-50/70"><tr><th className="th">Name</th><th className="th text-right">Share</th><th className="th text-right">Profit</th><th className="th text-right">Drawn</th><th className="th text-right">Balance</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {data.partners.map((p) => <tr key={p.name}><td className="td">{p.name} <span className="text-xs text-slate-400">{label(p.role)}</span></td><td className="td text-right">{p.percent}%</td><td className="td text-right">{fmt(p.share)}</td><td className="td text-right">{fmt(p.drawings)}</td><td className="td text-right font-semibold">{fmt(p.balance)}</td></tr>)}
                                    </tbody>
                                </Table>
                            </Card>
                        </div>
                        <div className="grid gap-6 lg:grid-cols-2">
                            <div><h3 className="mb-2 font-semibold">Shop</h3><PL data={data.shop} fmt={fmt} /></div>
                            <div><h3 className="mb-2 font-semibold">Clinic</h3><PL data={data.clinic} fmt={fmt} /></div>
                        </div>
                        <Card title="Where the money came from and went" padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Source</th><th className="th">Account</th><th className="th text-right">In</th><th className="th text-right">Out</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.sources.map((s, i) => <tr key={i}><td className="td">{label(s.type)}</td><td className="td">{s.account}</td><td className="td text-right text-emerald-700">{s.in > 0 ? fmt(s.in) : ''}</td><td className="td text-right text-rose-600">{s.out > 0 ? fmt(s.out) : ''}</td></tr>)}
                                </tbody>
                            </Table>
                        </Card>
                    </>
                )}

                {type === 'shop' && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat l="Bills" v={data.summary.invoices} /><Stat l="Net sales" v={fmt(data.summary.revenue)} /><Stat l="Gross profit" v={`${fmt(data.summary.gross)} (${data.summary.margin}%)`} /><Stat l="Net profit" v={fmt(data.summary.net)} /></div>
                        <PL data={data} fmt={fmt} />
                        {data.recurring.length > 0 && <Card title="Fixed monthly expenses included"><ul className="text-sm">{data.recurring.map((r) => <li key={r.name} className="flex justify-between py-1"><span>{r.name}</span><span>{fmt(r.amount)}</span></li>)}</ul></Card>}
                    </>
                )}

                {type === 'clinic' && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat l="Visits" v={`${data.summary.visits} (${data.summary.consults} consultations)`} /><Stat l="Collected" v={fmt(data.summary.total)} /><Stat l="Doctors' share" v={fmt(data.summary.doctor)} /><Stat l="Clinic net" v={fmt(data.summary.net)} /></div>
                        <div className="grid gap-6 lg:grid-cols-2">
                            <PL data={data} fmt={fmt} />
                            <Card title="By doctor" padded={false}>
                                <Table>
                                    <thead className="bg-slate-50/70"><tr><th className="th">Doctor</th><th className="th text-right">Visits</th><th className="th text-right">Billed</th><th className="th text-right">Share</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">{data.byDoctor.map((d) => <tr key={d.doctor}><td className="td">{d.doctor}</td><td className="td text-right">{d.visits}</td><td className="td text-right">{fmt(d.total)}</td><td className="td text-right font-semibold">{fmt(d.share)}</td></tr>)}</tbody>
                                </Table>
                            </Card>
                        </div>
                        <Card title="Share split, slip by slip" padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Slip</th><th className="th">Date</th><th className="th">Patient</th><th className="th">Doctor</th><th className="th text-right">Total</th><th className="th text-right">Doctor share</th><th className="th text-right">Shop share</th><th className="th text-right">Clinic share</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(data.slips ?? []).map((v) => (
                                        <tr key={v.id}>
                                            <td className="td"><Link href={route('ph.clinic.show', v.id)} className="font-semibold text-brand-600 hover:underline">{v.visit_no}</Link></td>
                                            <td className="td text-slate-600">{dateTime(v.visit_date)}</td>
                                            <td className="td">{v.patient_name}</td>
                                            <td className="td">{v.doctor ? <>{v.doctor.name} <span className="text-xs text-slate-400">({Number(v.doctor_percent)}%)</span></> : <Badge>Counter</Badge>}</td>
                                            <td className="td text-right font-semibold">{fmt(v.total)}</td>
                                            <td className="td text-right text-violet-700">{Number(v.doctor_share) > 0 ? fmt(v.doctor_share) : '-'}</td>
                                            <td className="td text-right">{fmt(v.shop_share)}</td>
                                            <td className="td text-right">{Number(v.clinic_share) > 0 ? fmt(v.clinic_share) : '-'}</td>
                                        </tr>
                                    ))}
                                    {!(data.slips ?? []).length && <tr><td colSpan={8} className="td text-slate-500">No slips in this period.</td></tr>}
                                </tbody>
                                {(data.slips ?? []).length > 0 && (
                                    <tfoot className="bg-slate-50 font-bold">
                                        <tr>
                                            <td className="td" colSpan={4}>Total ({data.slips.length} slips)</td>
                                            {['total', 'doctor_share', 'shop_share', 'clinic_share'].map((k) => <td key={k} className="td text-right">{fmt(data.slips.reduce((a, v) => a + Number(v[k]), 0))}</td>)}
                                        </tr>
                                    </tfoot>
                                )}
                            </Table>
                        </Card>
                    </>
                )}

                {type === 'growth' && (
                    data.months.length ? (
                        <>
                            <Card title="Month by month since the software started">
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={data.months}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                            <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={70} />
                                            <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                            <Legend />
                                            <Bar dataKey="shop_sales" name="Shop sales" fill="#6366f1" radius={[6, 6, 0, 0]} />
                                            <Bar dataKey="clinic" name="Clinic" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                                            <Bar dataKey="net" name="Net profit" fill="#10b981" radius={[6, 6, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </Card>
                            <Card padded={false}>
                                <Table>
                                    <thead className="bg-slate-50/70"><tr><th className="th">Month</th><th className="th text-right">Shop sales</th><th className="th text-right">Clinic</th><th className="th text-right">Gross profit</th><th className="th text-right">Purchases</th><th className="th text-right">Net profit</th><th className="th text-right">Growth</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {data.months.map((m) => <tr key={m.month}><td className="td font-medium">{m.month}</td><td className="td text-right">{fmt(m.shop_sales)}</td><td className="td text-right">{fmt(m.clinic)}</td><td className="td text-right">{fmt(m.gross)}</td><td className="td text-right">{fmt(m.purchases)}</td><td className={cx('td text-right font-semibold', m.net < 0 && 'text-rose-600')}>{fmt(m.net)}</td><td className="td text-right">{m.growth === null ? '-' : <Badge color={m.growth >= 0 ? 'green' : 'red'}>{m.growth > 0 ? '+' : ''}{m.growth}%</Badge>}</td></tr>)}
                                    </tbody>
                                </Table>
                            </Card>
                        </>
                    ) : <Card><Empty title="No history yet" /></Card>
                )}

                {type === 'daybook' && (
                    <>
                        <Card title={`Cash & bank on ${date(data.date)}`} padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Account</th><th className="th text-right">Opening</th><th className="th text-right">In</th><th className="th text-right">Out</th><th className="th text-right">Closing</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">{data.accounts.map((a) => <tr key={a.name}><td className="td font-medium">{a.name}</td><td className="td text-right">{fmt(a.opening)}</td><td className="td text-right text-emerald-700">{fmt(a.in)}</td><td className="td text-right text-rose-600">{fmt(a.out)}</td><td className="td text-right font-bold">{fmt(a.closing)}</td></tr>)}</tbody>
                            </Table>
                        </Card>
                        <div className="grid gap-6 lg:grid-cols-2">
                            <Card title={`Shop bills (${data.sales.length})`} padded={false}>
                                <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">{data.sales.map((s) => <li key={s.id}><Link href={route('sales.show', s.id)} className="flex justify-between px-5 py-2 text-sm hover:bg-slate-50"><span>{s.invoice_no} <span className="text-slate-500">{s.customer?.name ?? 'Walk-in'}</span></span><span>{fmt(s.grand_total)} <span className="text-xs text-slate-400">{s.payment_method}</span></span></Link></li>)}</ul>
                                <div className="border-t px-5 py-2 text-right text-sm font-semibold">{fmt(data.sales.reduce((a, s) => a + Number(s.grand_total), 0))}</div>
                            </Card>
                            <Card title={`Clinic slips (${data.visits.length})`} padded={false}>
                                <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">{data.visits.map((v) => <li key={v.id}><Link href={route('ph.clinic.show', v.id)} className="flex justify-between px-5 py-2 text-sm hover:bg-slate-50"><span>#{v.token_no} {v.patient_name} <span className="text-slate-500">{v.doctor?.name ?? 'Counter'}</span></span><span>{fmt(v.total)}</span></Link></li>)}</ul>
                                <div className="border-t px-5 py-2 text-right text-sm font-semibold">{fmt(data.visits.reduce((a, v) => a + Number(v.total), 0))}</div>
                            </Card>
                        </div>
                        <Card title="All money movements" padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Time</th><th className="th">Account</th><th className="th">Type</th><th className="th">Reference</th><th className="th text-right">In</th><th className="th text-right">Out</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">{data.entries.map((e) => <tr key={e.id}><td className="td">{dateTime(e.entry_date)}</td><td className="td">{e.account?.name}</td><td className="td">{label(e.type)}</td><td className="td font-mono text-xs">{e.reference}</td><td className="td text-right text-emerald-700">{e.amount_in > 0 ? fmt(e.amount_in) : ''}</td><td className="td text-right text-rose-600">{e.amount_out > 0 ? fmt(e.amount_out) : ''}</td></tr>)}</tbody>
                            </Table>
                        </Card>
                    </>
                )}

                {(type === 'customers' || type === 'suppliers') && (
                    <Card title={`Total outstanding ${fmt(data.total)}`} padded={false}>
                        <Table>
                            <thead className="bg-slate-50/70"><tr><th className="th">{type === 'customers' ? 'Customer' : 'Supplier'}</th><th className="th">Phone</th><th className="th text-right">Unpaid bills</th><th className="th">Oldest bill</th><th className="th text-right">Days</th><th className="th text-right">Balance</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.rows.map((r) => (
                                    <tr key={r.customer_id ?? r.supplier_id}>
                                        <td className="td"><Link href={route(type === 'customers' ? 'ph.statement.customer' : 'ph.statement.supplier', r.customer_id ?? r.supplier_id)} className="font-medium text-brand-600 hover:underline">{r.name}</Link> {r.code && <span className="text-xs text-slate-400">{r.code}</span>}</td>
                                        <td className="td text-slate-600">{r.phone}</td><td className="td text-right">{r.bills}</td><td className="td">{date(r.oldest)}</td>
                                        <td className="td text-right"><Badge color={r.days > 90 ? 'red' : r.days > 30 ? 'yellow' : 'green'}>{r.days} days</Badge></td>
                                        <td className="td text-right font-semibold">{fmt(r.balance)}</td>
                                    </tr>
                                ))}
                                {!data.rows.length && <tr><td colSpan={6} className="td text-slate-500">Nothing outstanding.</td></tr>}
                            </tbody>
                        </Table>
                    </Card>
                )}

                {type === 'expiry' && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-3"><Stat l="Expired in stock" v={data.expired} /><Stat l="Expiring soon" v={data.soon} /><Stat l="Value (cost)" v={fmt(data.value)} /></div>
                        <Card padded={false}>
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Medicine</th><th className="th">Branch</th><th className="th">Batch</th><th className="th">Expiry</th><th className="th text-right">Qty</th><th className="th text-right">Value</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">{data.rows.map((r) => <tr key={r.id}><td className="td font-medium">{r.product}</td><td className="td">{r.branch}</td><td className="td font-mono text-xs">{r.batch_no}</td><td className="td">{date(r.exp_date)} <Badge color={r.days < 0 ? 'red' : 'yellow'}>{r.days < 0 ? `expired ${-r.days}d` : `${r.days}d`}</Badge></td><td className="td text-right">{qty(r.qty)}</td><td className="td text-right">{fmt(r.value)}</td></tr>)}</tbody>
                            </Table>
                        </Card>
                    </>
                )}
            </div>
        </AppLayout>
    );
}

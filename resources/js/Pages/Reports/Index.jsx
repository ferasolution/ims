import { Link, router } from '@inertiajs/react';
import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, Input, PageHeader, Select, Table, cx } from '@/Components/ui';
import { qty, useCurrency } from '@/lib/format';

const PRESETS = [
    ['Today', 0, 0],
    ['Last 7 days', 6, 0],
    ['Last 30 days', 29, 0],
    ['This month', 'month', 0],
];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function Reports({ type, types, filters, branches, canAllBranches, report }) {
    const fmt = useCurrency();
    const [range, setRange] = useState(filters);
    const value = (v, t) => (t === 'money' ? fmt(v) : t === 'qty' ? qty(v) : t === 'percent' ? `${v}%` : t === 'int' ? Number(v).toLocaleString('en-US') : v ?? '-');

    const apply = (next) => router.get(route('reports.index', { type }), next, { preserveState: true, preserveScroll: true });
    const preset = (back) => {
        const to = new Date();
        const from = new Date();
        if (back === 'month') from.setDate(1);
        else from.setDate(from.getDate() - back);
        const next = { ...range, from: iso(from), to: iso(to) };
        setRange(next);
        apply(next);
    };

    const chartData = report.chart ? report.rows.slice(0, report.chart.limit ?? report.rows.length) : [];

    return (
        <AppLayout title={types[type]}>
            <div className="no-print">
                <PageHeader
                    title="Reports"
                    subtitle="Pick a report, a date range and a branch. Export any report to CSV for Excel."
                    actions={
                        <>
                            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
                            <Button variant="secondary" icon={Download} onClick={() => (window.location.href = route('reports.export', { type, ...range }))}>Export CSV</Button>
                        </>
                    }
                />
                <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
                    {Object.entries(types).map(([k, v]) => (
                        <Link key={k} href={route('reports.index', { type: k, ...range })} preserveScroll className={cx('rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap', k === type ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
                            {v}
                        </Link>
                    ))}
                </div>
                <Card className="mb-6">
                    <div className="flex flex-wrap items-end gap-3">
                        {!report.dateless && (
                            <>
                                <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
                                <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
                            </>
                        )}
                        {canAllBranches && (
                            <Select label="Branch" value={range.branch} onChange={(e) => setRange({ ...range, branch: e.target.value })} options={[{ value: 'all', label: 'All branches' }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]} />
                        )}
                        <Button onClick={() => apply(range)}>Apply</Button>
                        {!report.dateless && (
                            <div className="flex flex-wrap gap-1">
                                {PRESETS.map(([l, back]) => (
                                    <button key={l} onClick={() => preset(back)} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">{l}</button>
                                ))}
                            </div>
                        )}
                    </div>
                </Card>
            </div>

            <div className="print-area">
                <h2 className="mb-4 hidden text-xl font-bold print:block">{types[type]} {!report.dateless && `(${range.from} to ${range.to})`}</h2>
                {report.summary && (
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {report.summary.map((s) => (
                            <div key={s.label} className="card p-5">
                                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{s.label}</p>
                                <p className="mt-2 text-2xl font-bold text-slate-900">{value(s.value, s.type)}</p>
                            </div>
                        ))}
                    </div>
                )}

                {report.chart && chartData.length > 1 && (
                    <Card className="no-print mb-6">
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                {report.chart.kind === 'bar' ? (
                                    <BarChart data={chartData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey={report.chart.x} tick={{ fontSize: 10, fill: '#64748b' }} interval={0} tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 13)}…` : v)} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `$${v}`} />
                                        <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                        <Bar dataKey={report.chart.y} fill="#6366f1" radius={[6, 6, 0, 0]} />
                                    </BarChart>
                                ) : (
                                    <LineChart data={chartData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey={report.chart.x} tick={{ fontSize: 11, fill: '#64748b' }} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `$${v}`} />
                                        <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                        <Line type="monotone" dataKey={report.chart.y} stroke="#6366f1" strokeWidth={2.5} dot={false} />
                                    </LineChart>
                                )}
                            </ResponsiveContainer>
                        </div>
                    </Card>
                )}

                <Card padded={false}>
                    {report.rows.length ? (
                        <Table>
                            <thead className="bg-slate-50/70">
                                <tr>{report.columns.map((c) => <th key={c.key} className={cx('th', c.type && c.type !== 'text' && 'text-right')}>{c.label}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {report.rows.map((r, i) => (
                                    <tr key={i} className={type === 'profit' && ['Net revenue', 'Gross profit'].includes(r.line) ? 'bg-slate-50 font-bold' : ''}>
                                        {report.columns.map((c) => (
                                            <td key={c.key} className={cx('td', c.type && c.type !== 'text' && 'text-right', c.type === 'money' && r[c.key] < 0 && 'text-rose-600')}>
                                                {value(r[c.key], c.type)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    ) : (
                        <Empty title="No data for this period" text="Try a wider date range or another branch." />
                    )}
                </Card>
            </div>
        </AppLayout>
    );
}

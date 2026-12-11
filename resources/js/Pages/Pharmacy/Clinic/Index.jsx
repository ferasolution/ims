import { Link, router, usePage } from '@inertiajs/react';
import { Stethoscope, Clock, BellRing, CheckCircle2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter } from '@/Components/ui';
import { date, dateTime, useCurrency, usePermissions } from '@/lib/format';
import { reminderMessage, waLink } from '@/lib/whatsapp';

const STATUS = { waiting: ['yellow', 'Waiting'], completed: ['green', 'Billed'], cancelled: ['red', 'Cancelled'] };
const dayDiff = (d) => Math.round((new Date(`${String(d).slice(0, 10)}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);

export default function ClinicIndex({ visits, totals, today, filters, doctors, waiting = [], followUps = [] }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const remind = (f) => {
        if (tenant.whatsapp_connected) {
            router.post(route('whatsapp.reminder', f.id), {}, { preserveScroll: true });
            return;
        }
        window.open(waLink(f.patient_phone, reminderMessage(f, tenant), tenant.settings.whatsapp_country_code), '_blank');
        router.post(route('ph.clinic.sent', f.id), { kind: 'reminder' }, { preserveScroll: true });
    };
    return (
        <AppLayout title="Clinic visits">
            <PageHeader title="Visits & follow-ups" subtitle={`Today: ${today.n} visits · ${fmt(today.total)} collected`} actions={can('clinic.create') && <Button icon={Stethoscope} href={route('ph.clinic.create')}>New visit</Button>} />
            <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard label="Visits" value={totals.n} tone="sky" />
                <StatCard label="Fees" value={fmt(totals.fees)} hint={`Medicine ${fmt(totals.meds)}`} tone="indigo" />
                <StatCard label="Collected" value={fmt(totals.total)} tone="green" />
            </div>
            <div className="mb-6 grid gap-6 lg:grid-cols-2">
                <Card title={<span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Waiting for checkout ({waiting.length})</span>} padded={false}>
                    {waiting.length ? (
                        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                            {waiting.map((w) => (
                                <li key={w.id} className="flex items-center gap-3 px-5 py-2.5">
                                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-900 text-lg font-extrabold text-white">{w.token_no}</div>
                                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{w.patient_name}</div><div className="text-xs text-slate-500">{w.doctor?.name} · since {dateTime(w.visit_date)}</div></div>
                                    {can('clinic.create') && <Button size="sm" href={route('ph.clinic.checkout', w.id)}>Checkout</Button>}
                                </li>
                            ))}
                        </ul>
                    ) : <p className="px-5 py-4 text-sm text-slate-500">No patient waiting.</p>}
                </Card>
                <Card title={<span className="flex items-center gap-2"><BellRing className="h-4 w-4" /> Follow-up reminders</span>} padded={false}>
                    {followUps.length ? (
                        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                            {followUps.map((f) => {
                                const d = dayDiff(f.follow_up_date);
                                return (
                                    <li key={f.id} className="flex items-center gap-3 px-5 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-semibold">{f.patient_name} <span className="font-normal text-slate-500">{f.patient_phone}</span></div>
                                            <div className="text-xs text-slate-500">{f.doctor?.name} · check-up {date(f.follow_up_date)} <Badge color={d < 0 ? 'red' : d <= 1 ? 'yellow' : 'gray'}>{d < 0 ? `${-d}d overdue` : d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d}d`}</Badge></div>
                                        </div>
                                        {f.reminder_sent_at && <span className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> sent</span>}
                                        {f.patient_phone ? <Button size="sm" variant={f.reminder_sent_at ? 'secondary' : 'success'} onClick={() => remind(f)}>{f.reminder_sent_at ? 'Again' : 'WhatsApp'}</Button> : <span className="text-xs text-slate-400">no mobile</span>}
                                    </li>
                                );
                            })}
                        </ul>
                    ) : <p className="px-5 py-4 text-sm text-slate-500">No check-ups due in the next 3 days.</p>}
                </Card>
            </div>

            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-7">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Patient, mobile or slip no." />
                    <Select value={filters.doctor ?? ''} onChange={(e) => applyFilter(filters, 'doctor', e.target.value)} placeholder="All doctors" options={doctors.map((d) => ({ value: d.id, label: d.name }))} />
                    <Select value={filters.type ?? ''} onChange={(e) => applyFilter(filters, 'type', e.target.value)} placeholder="All types" options={[{ value: 'consultation', label: 'Consultation' }, { value: 'counter', label: 'Counter / loose' }]} />
                    <Select value={filters.status ?? ''} onChange={(e) => applyFilter(filters, 'status', e.target.value)} placeholder="All status" options={[{ value: 'waiting', label: 'Waiting' }, { value: 'completed', label: 'Billed' }, { value: 'cancelled', label: 'Cancelled' }]} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {visits.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Slip</th><th className="th">Date</th><th className="th">Patient</th><th className="th">Doctor</th><th className="th">Status</th><th className="th text-right">Fee</th><th className="th text-right">Medicine</th><th className="th text-right">Total</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {visits.data.map((v) => (
                                <tr key={v.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('ph.clinic.show', v.id)} className="font-semibold text-brand-600 hover:underline">{v.visit_no}</Link><div className="text-xs text-slate-500">Token #{v.token_no}</div></td>
                                    <td className="td text-slate-600">{dateTime(v.visit_date)}</td>
                                    <td className="td">{v.patient_name}<div className="text-xs text-slate-500">{v.patient_phone}</div></td>
                                    <td className="td">{v.doctor?.name ?? <Badge>Counter</Badge>}</td>
                                    <td className="td">{(() => { const [c, l] = STATUS[v.status] ?? STATUS.completed; return v.status === 'waiting' && can('clinic.create') ? <Link href={route('ph.clinic.checkout', v.id)}><Badge color={c}>{l}, checkout</Badge></Link> : <Badge color={c}>{l}</Badge>; })()}</td>
                                    <td className="td text-right">{fmt(v.fee)}</td>
                                    <td className="td text-right">{fmt(v.medicine_total)}</td>
                                    <td className="td text-right font-semibold">{fmt(v.total)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : <Empty title="No visits found" />}
                <Pagination meta={visits} />
            </Card>
        </AppLayout>
    );
}

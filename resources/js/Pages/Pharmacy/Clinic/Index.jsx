import { Link } from '@inertiajs/react';
import { Stethoscope } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Empty, Input, PageHeader, Pagination, SearchBox, Select, StatCard, Table, applyFilter } from '@/Components/ui';
import { dateTime, useCurrency, usePermissions } from '@/lib/format';

export default function ClinicIndex({ visits, totals, today, filters, doctors }) {
    const fmt = useCurrency();
    const can = usePermissions();
    return (
        <AppLayout title="Clinic visits">
            <PageHeader title="Visits & fee slips" subtitle={`Today: ${today.n} visits · ${fmt(today.total)} collected`} actions={can('clinic.create') && <Button icon={Stethoscope} href={route('ph.clinic.create')}>New visit</Button>} />
            <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <StatCard label="Visits" value={totals.n} tone="sky" />
                <StatCard label="Fees" value={fmt(totals.fees)} hint={`Medicine ${fmt(totals.meds)}`} tone="indigo" />
                <StatCard label="Collected" value={fmt(totals.total)} tone="green" />
                <StatCard label="Doctors' share" value={fmt(totals.doctor)} tone="violet" />
                <StatCard label="Shop / clinic share" value={fmt(totals.shop)} hint={`Clinic ${fmt(totals.clinic)}`} tone="amber" />
            </div>
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-6">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Patient, mobile or slip no." />
                    <Select value={filters.doctor ?? ''} onChange={(e) => applyFilter(filters, 'doctor', e.target.value)} placeholder="All doctors" options={doctors.map((d) => ({ value: d.id, label: d.name }))} />
                    <Select value={filters.type ?? ''} onChange={(e) => applyFilter(filters, 'type', e.target.value)} placeholder="All types" options={[{ value: 'consultation', label: 'Consultation' }, { value: 'counter', label: 'Counter / loose' }]} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                    <Input type="date" value={filters.to ?? ''} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                </div>
                {visits.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Slip</th><th className="th">Date</th><th className="th">Patient</th><th className="th">Doctor</th><th className="th text-right">Fee</th><th className="th text-right">Medicine</th><th className="th text-right">Total</th><th className="th text-right">Doctor</th><th className="th text-right">Shop</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {visits.data.map((v) => (
                                <tr key={v.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('ph.clinic.show', v.id)} className="font-semibold text-brand-600 hover:underline">{v.visit_no}</Link><div className="text-xs text-slate-500">Token #{v.token_no}</div></td>
                                    <td className="td text-slate-600">{dateTime(v.visit_date)}</td>
                                    <td className="td">{v.patient_name}<div className="text-xs text-slate-500">{v.patient_phone}</div></td>
                                    <td className="td">{v.doctor?.name ?? <Badge>Counter</Badge>}</td>
                                    <td className="td text-right">{fmt(v.fee)}</td>
                                    <td className="td text-right">{fmt(v.medicine_total)}</td>
                                    <td className="td text-right font-semibold">{fmt(v.total)}</td>
                                    <td className="td text-right text-violet-700">{v.doctor_share > 0 ? fmt(v.doctor_share) : '-'}</td>
                                    <td className="td text-right">{fmt(v.shop_share)}</td>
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

import { Link, usePage } from '@inertiajs/react';
import { Printer, MessageCircle, Stethoscope } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, PageHeader } from '@/Components/ui';
import { dateTime, qty, useCurrency, usePermissions } from '@/lib/format';
import { waLink } from '@/lib/whatsapp';

export default function FeeSlip({ visit }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const items = visit.sale?.items ?? [];
    const msg = [`*${tenant.name}*`, `Slip ${visit.visit_no} · Token #${visit.token_no}`, visit.doctor ? `Doctor: ${visit.doctor.name}` : null,
        visit.fee > 0 ? `Fee: ${fmt(visit.fee)}` : null, ...items.map((i) => `- ${i.product?.name} ${i.product?.potency ?? ''} ${i.sale_mode === 'loose' ? `${Number(i.loose_qty)} ${i.loose_unit}` : `x${Number(i.quantity)}`}: ${fmt(i.subtotal)}`),
        `*Total: ${fmt(visit.total)}*`, visit.prescription ? `\nAdvice: ${visit.prescription}` : null].filter(Boolean).join('\n');

    return (
        <AppLayout title={visit.visit_no}>
            <div className="no-print">
                <PageHeader title={`Fee slip ${visit.visit_no}`} back={route('ph.clinic.index')} actions={
                    <>
                        {visit.patient_phone && <a href={waLink(visit.patient_phone, msg, tenant.settings.whatsapp_country_code)} target="_blank" rel="noreferrer"><Button variant="secondary" icon={MessageCircle}>WhatsApp</Button></a>}
                        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
                        {can('clinic.create') && <Button icon={Stethoscope} href={route('ph.clinic.create')}>Next patient</Button>}
                    </>
                } />
            </div>
            <div className="print-area card mx-auto max-w-md p-6 font-mono text-sm">
                <div className="text-center">
                    <div className="text-lg font-bold">{tenant.name}</div>
                    <div className="text-xs">{visit.branch?.name} · {visit.branch?.address}</div>
                    <div className="text-xs">{visit.branch?.phone}</div>
                    <div className="mx-auto mt-3 inline-block rounded-xl border-2 border-slate-800 px-6 py-2">
                        <div className="text-xs uppercase">Token</div>
                        <div className="text-3xl font-extrabold">{visit.token_no}</div>
                    </div>
                </div>
                <div className="my-3 border-t border-dashed border-slate-400" />
                <div className="flex justify-between"><span>Slip</span><b>{visit.visit_no}</b></div>
                <div className="flex justify-between"><span>Date</span><span>{dateTime(visit.visit_date)}</span></div>
                <div className="flex justify-between"><span>Patient</span><span>{visit.patient_name}</span></div>
                {visit.patient_age && <div className="flex justify-between"><span>Age</span><span>{visit.patient_age} yrs {visit.patient_gender ? `· ${visit.patient_gender}` : ''}</span></div>}
                {visit.customer?.code && <div className="flex justify-between"><span>Patient code</span><span>{visit.customer.code}</span></div>}
                <div className="flex justify-between"><span>{visit.doctor ? 'Doctor' : 'Type'}</span><span>{visit.doctor ? `${visit.doctor.name} ${visit.doctor.qualification ?? ''}` : 'Counter sale'}</span></div>
                {visit.complaint && <div className="mt-2"><span className="text-xs uppercase">Complaint</span><div>{visit.complaint}</div></div>}
                <div className="my-3 border-t border-dashed border-slate-400" />
                {visit.fee > 0 && <div className="flex justify-between"><span>Consultation fee</span><span>{fmt(visit.fee)}</span></div>}
                {items.map((i) => (
                    <div key={i.id} className="flex justify-between"><span>{i.product?.name} {i.product?.potency} {i.sale_mode === 'loose' ? `${qty(i.loose_qty)} ${i.loose_unit}` : `x${qty(i.quantity)}`}</span><span>{fmt(i.subtotal)}</span></div>
                ))}
                {visit.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{fmt(visit.discount)}</span></div>}
                <div className="mt-1 flex justify-between text-base font-bold"><span>TOTAL</span><span>{fmt(visit.total)}</span></div>
                <div className="flex justify-between text-xs"><span>Paid ({visit.payment_method})</span><span>{fmt(visit.paid_amount)}</span></div>
                {visit.prescription && (
                    <>
                        <div className="my-3 border-t border-dashed border-slate-400" />
                        <div className="text-xs uppercase">Prescription / advice</div>
                        <div className="whitespace-pre-wrap">{visit.prescription}</div>
                    </>
                )}
                <div className="my-3 border-t border-dashed border-slate-400" />
                <div className="text-center text-xs">{tenant.settings.receipt_footer}</div>
            </div>
            {can('clinic.edit') && (
                <div className="no-print mx-auto mt-4 max-w-md rounded-xl bg-white p-4 text-sm shadow-xs ring-1 ring-slate-200">
                    <div className="mb-2 text-xs font-semibold text-slate-500 uppercase">Split (internal, not printed)</div>
                    {visit.doctor_share > 0 && <div className="flex justify-between"><span>{visit.doctor?.name} ({visit.doctor_percent}%)</span><span className="font-semibold">{fmt(visit.doctor_share)}</span></div>}
                    <div className="flex justify-between"><span>Shop</span><span className="font-semibold">{fmt(visit.shop_share)}</span></div>
                    {visit.clinic_share > 0 && <div className="flex justify-between"><span>Clinic</span><span className="font-semibold">{fmt(visit.clinic_share)}</span></div>}
                    <div className="flex justify-between text-slate-500"><span>Medicine cost</span><span>{fmt(visit.medicine_cost)}</span></div>
                    <div className="mt-1"><Badge color={visit.type === 'consultation' ? 'blue' : 'gray'}>{visit.type}</Badge> <span className="text-xs text-slate-500">by {visit.user?.name}</span></div>
                </div>
            )}
        </AppLayout>
    );
}

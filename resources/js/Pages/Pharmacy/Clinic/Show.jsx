import { router, usePage } from '@inertiajs/react';
import { Printer, MessageCircle, Stethoscope, ClipboardCheck, XCircle, CheckCircle2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, PageHeader } from '@/Components/ui';
import { date, dateTime, qty, useCurrency, usePermissions } from '@/lib/format';
import { visitMessage, waLink } from '@/lib/whatsapp';
import { printNode } from '@/Components/Receipt';

const Line = () => <div className="my-3 border-t border-dashed border-slate-400" />;
const Row = ({ l, v, b }) => <div className="flex justify-between gap-4"><span>{l}</span><span className={b ? 'font-bold' : 'text-right'}>{v}</span></div>;

export default function ClinicVisitShow({ visit }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const items = visit.sale?.items ?? [];
    const waiting = visit.status === 'waiting';
    const cancelled = visit.status === 'cancelled';
    const country = tenant.settings.whatsapp_country_code;

    const header = (
        <div className="text-center">
            {tenant.logo && <img src={tenant.logo} alt="" className="mx-auto mb-1 h-16 object-contain" />}
            <div className="text-lg font-bold">{tenant.name}</div>
            {tenant.settings?.tagline && <div className="text-xs italic">{tenant.settings.tagline}</div>}
            <div className="text-xs">{visit.branch?.name}{visit.branch?.address ? ` · ${visit.branch.address}` : ''}</div>
            {visit.branch?.phone && <div className="text-xs">{visit.branch.phone}</div>}
        </div>
    );

    const sendRx = () => {
        if (tenant.whatsapp_connected) {
            router.post(route('whatsapp.visit', visit.id), {}, { preserveScroll: true });
            return;
        }
        window.open(waLink(visit.patient_phone, visitMessage(visit, tenant), country), '_blank');
        router.post(route('ph.clinic.sent', visit.id), { kind: 'rx' }, { preserveScroll: true });
    };

    return (
        <AppLayout title={waiting ? `Token ${visit.token_no}` : visit.visit_no}>
            <div className="no-print">
                <PageHeader
                    title={waiting ? `Token #${visit.token_no} · ${visit.patient_name}` : `${visit.type === 'counter' ? 'Counter bill' : 'Clinic bill'} ${visit.visit_no}`}
                    subtitle={waiting ? 'Waiting with the doctor. Bill at checkout when the patient leaves.' : cancelled ? 'Cancelled, patient left without billing.' : undefined}
                    back={route('ph.clinic.index')}
                    actions={
                        <>
                            <Button variant="secondary" icon={Printer} onClick={() => printNode('.clinic-slip')}>{waiting ? 'Print token' : 'Print bill'}</Button>
                            {waiting && can('clinic.create') && (
                                <>
                                    <Button variant="ghost" className="text-rose-600" icon={XCircle} onClick={() => confirm('Patient left without checkout? This cancels the token.') && router.post(route('ph.clinic.cancel', visit.id))}>Cancel</Button>
                                    <Button icon={ClipboardCheck} href={route('ph.clinic.checkout', visit.id)}>Checkout & bill</Button>
                                </>
                            )}
                            {!waiting && !cancelled && visit.patient_phone && (
                                <Button variant="success" icon={visit.rx_sent_at ? CheckCircle2 : MessageCircle} onClick={sendRx}>{visit.rx_sent_at ? 'Sent, send again' : 'WhatsApp prescription'}</Button>
                            )}
                            {!waiting && can('clinic.create') && <Button variant="secondary" icon={Stethoscope} href={route('ph.clinic.create')}>Next patient</Button>}
                        </>
                    }
                />
            </div>

            {waiting || cancelled ? (
                <div className="clinic-slip mx-auto w-[272px] bg-white px-1 py-2 font-mono text-[11px] leading-snug text-black shadow-sm ring-1 ring-slate-200">
                    {header}
                    <Line />
                    <div className="text-center">
                        <div className="text-xs tracking-widest uppercase">Token</div>
                        <div className="text-7xl leading-none font-extrabold">{visit.token_no}</div>
                        <div className="mt-4 text-xs uppercase">Doctor</div>
                        <div className="text-xl font-bold">{visit.doctor?.name}</div>
                        {visit.doctor?.qualification && <div className="text-xs">{visit.doctor.qualification}</div>}
                    </div>
                    <Line />
                    <div className="text-center">
                        <div className="text-xl font-bold">{visit.patient_name}</div>
                        <div className="mt-1 text-sm">{[visit.patient_age && `${visit.patient_age} yrs`, visit.patient_gender && visit.patient_gender[0].toUpperCase() + visit.patient_gender.slice(1)].filter(Boolean).join(' · ')}</div>
                        {visit.patient_phone && <div className="text-sm">{visit.patient_phone}</div>}
                        {visit.customer?.code && <div className="text-xs">Patient code {visit.customer.code}</div>}
                    </div>
                    <Line />
                    <div className="flex justify-between text-xs"><span>{visit.visit_no}</span><span>{dateTime(visit.visit_date)}</span></div>
                    {cancelled && <div className="mt-3 text-center"><Badge color="red">Cancelled</Badge></div>}
                </div>
            ) : (
                <div className="clinic-slip mx-auto w-[272px] bg-white px-1 py-2 font-mono text-[11px] leading-snug text-black shadow-sm ring-1 ring-slate-200">
                    {header}
                    <Line />
                    <Row l="Bill" v={<b>{visit.visit_no}</b>} />
                    <Row l="Date" v={dateTime(visit.completed_at ?? visit.visit_date)} />
                    {visit.type === 'consultation' && <Row l="Token" v={`#${visit.token_no}`} />}
                    <Row l="Patient" v={visit.patient_name} />
                    {(visit.patient_age || visit.patient_gender) && <Row l="Age / gender" v={[visit.patient_age && `${visit.patient_age} yrs`, visit.patient_gender].filter(Boolean).join(' · ')} />}
                    {visit.patient_phone && <Row l="Mobile" v={visit.patient_phone} />}
                    {visit.doctor && <Row l="Doctor" v={`${visit.doctor.name} ${visit.doctor.qualification ?? ''}`} />}

                    {(visit.complaint || visit.doctor_notes) && (
                        <>
                            <Line />
                            {visit.complaint && <div><div className="text-xs uppercase">Symptoms</div><div className="whitespace-pre-wrap">{visit.complaint}</div></div>}
                            {visit.doctor_notes && <div className="mt-2"><div className="text-xs uppercase">Doctor's notes</div><div className="whitespace-pre-wrap">{visit.doctor_notes}</div></div>}
                        </>
                    )}

                    <Line />
                    {(visit.med_tablets || visit.med_syrup_ml) && (
                        <div className="mb-2">
                            <div className="text-xs uppercase">Medicines given</div>
                            {visit.med_tablets && <Row l={`Tablets: ${visit.med_tablets} g${Number(visit.med_tablets_rate) > 0 ? ` × ${Number(visit.med_tablets_qty)} @ ${fmt(visit.med_tablets_rate)}` : ''}`} v={Number(visit.med_tablets_rate) > 0 ? fmt(Number(visit.med_tablets_qty) * Number(visit.med_tablets_rate)) : ''} />}
                            {visit.med_syrup_ml && <Row l={`Drops / liquid: ${visit.med_syrup_ml} ML${Number(visit.med_syrup_rate) > 0 ? ` × ${Number(visit.med_syrup_qty)} @ ${fmt(visit.med_syrup_rate)}` : ''}`} v={Number(visit.med_syrup_rate) > 0 ? fmt(Number(visit.med_syrup_qty) * Number(visit.med_syrup_rate)) : ''} />}
                        </div>
                    )}
                    {visit.fee > 0 && <Row l="Consultation fee" v={fmt(visit.fee)} />}
                    {items.map((i) => (
                        <Row key={i.id} l={`${i.product?.name} ${i.product?.potency ?? ''} ${i.sale_mode === 'loose' ? `${qty(i.loose_qty)} ${i.loose_unit}` : `x${qty(i.quantity)}`}`} v={fmt(i.subtotal)} />
                    ))}
                    {visit.discount > 0 && <Row l="Discount" v={`-${fmt(visit.discount)}`} />}
                    <div className="mt-1 flex justify-between text-base font-bold"><span>TOTAL</span><span>{fmt(visit.total)}</span></div>
                    <div className="flex justify-between text-xs"><span>Paid ({visit.payment_method})</span><span>{fmt(visit.paid_amount)}</span></div>

                    {visit.prescription && (<><Line /><div className="text-xs uppercase">How to take</div><div className="whitespace-pre-wrap">{visit.prescription}</div></>)}
                    {visit.advice && (<><Line /><div className="text-xs uppercase">Medicines for later</div><div className="whitespace-pre-wrap">{visit.advice}</div></>)}
                    {visit.follow_up_date && (
                        <>
                            <Line />
                            <div className="rounded-lg border-2 border-slate-800 p-2 text-center">
                                <div className="text-xs uppercase">Next check-up</div>
                                <div className="text-lg font-bold">{date(visit.follow_up_date)}</div>
                            </div>
                        </>
                    )}
                    <Line />
                    <div className="text-center text-xs">{tenant.settings.receipt_footer}</div>
                </div>
            )}
        </AppLayout>
    );
}

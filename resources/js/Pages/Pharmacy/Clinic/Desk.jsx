import { Link, useForm } from '@inertiajs/react';
import { Stethoscope, Search, Trash2, User, Pill, Printer, Ticket, ShoppingBasket, Clock, ClipboardCheck, CalendarPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, PageHeader, Select, Textarea, cx } from '@/Components/ui';
import { qty, useCurrency } from '@/lib/format';

const fullName = (p) => [p.name, p.potency].filter(Boolean).join(' ');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const since = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`; };

function Queue({ waiting, current }) {
    return (
        <Card title={<span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Waiting for checkout ({waiting.length})</span>} padded={false}>
            {waiting.length ? (
                <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto">
                    {waiting.map((w) => (
                        <li key={w.id} className={cx('flex items-center gap-3 px-4 py-2.5', current === w.id && 'bg-sky-50')}>
                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-900 text-lg font-extrabold text-white">{w.token_no}</div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold text-slate-800">{w.patient_name}</div>
                                <div className="truncate text-xs text-slate-500">{w.doctor?.name} · {since(w.visit_date)} ago</div>
                            </div>
                            {current !== w.id && <Link href={route('ph.clinic.checkout', w.id)} className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700">Checkout</Link>}
                        </li>
                    ))}
                </ul>
            ) : <p className="px-5 py-4 text-sm text-slate-500">No patient waiting.</p>}
        </Card>
    );
}

export default function ClinicDesk({ branch, doctors, myDoctorId, customers, products, settings, waiting = [], visit = null }) {
    const fmt = useCurrency();
    const checkout = !!visit;
    const [mode] = useState(checkout ? 'checkout' : 'token');
    const [term, setTerm] = useState('');
    const [custTerm, setCustTerm] = useState('');
    const firstDoc = visit?.doctor_id ?? myDoctorId ?? doctors[0]?.id ?? '';
    const { data, setData, post, processing, errors, transform } = useForm({
        customer_id: '', patient_name: '', patient_phone: '', patient_age: '', patient_gender: '',
        doctor_id: firstDoc ? String(firstDoc) : '', fee: visit ? visit.fee : (doctors.find((d) => d.id === firstDoc)?.fee ?? 0),
        complaint: '', doctor_notes: '', prescription: '', advice: '', follow_up_date: '',
        items: [], discount: '', payment_method: 'cash',
        med_tablet: false, med_tablets: '', med_syrup: false, med_syrup_ml: '',
        med_tablets_qty: '1', med_tablets_rate: '', med_syrup_qty: '1', med_syrup_rate: '',
    });
    const [discType, setDiscType] = useState('amount');
    const doctor = mode === 'counter' ? null : doctors.find((d) => String(d.id) === String(data.doctor_id));

    const matches = useMemo(() => {
        const t = term.trim().toLowerCase();
        if (!t) return [];
        return products.filter((p) => `${p.name} ${p.potency ?? ''} ${p.sku} ${p.barcode ?? ''}`.toLowerCase().includes(t)).slice(0, 12);
    }, [term, products]);
    const custMatches = useMemo(() => {
        const t = custTerm.trim().toLowerCase();
        if (!t) return [];
        return customers.filter((c) => `${c.name} ${c.phone ?? ''} ${c.code ?? ''}`.toLowerCase().includes(t)).slice(0, 8);
    }, [custTerm, customers]);
    const customer = customers.find((c) => String(c.id) === String(data.customer_id));

    const add = (p) => {
        const loose = p.allow_loose;
        const size = (settings.loose_sizes || []).find((s) => s.unit === p.loose_unit);
        setData('items', [...data.items, {
            key: `${p.id}-${Date.now()}`, product_id: p.id, name: fullName(p), stock: Number(p.stock), pack_size: Number(p.pack_size), loose_unit: p.loose_unit,
            mode: loose ? 'loose' : 'pack', loose_qty: loose ? (size?.qty ?? 10) : '', quantity: loose ? '' : 1,
            unit_price: loose ? Number(p.loose_price) : Number(p.price), pack_price: Number(p.price), loose_price: Number(p.loose_price), allow_loose: p.allow_loose,
        }]);
        setTerm('');
    };
    const upd = (key, patch) => setData('items', data.items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    const lineTotal = (i) => (i.mode === 'loose' ? Number(i.loose_qty || 0) : Number(i.quantity || 0)) * Number(i.unit_price || 0);
    const tabAmt = data.med_tablet ? Number(data.med_tablets_qty || 0) * Number(data.med_tablets_rate || 0) : 0;
    const syrAmt = data.med_syrup ? Number(data.med_syrup_qty || 0) * Number(data.med_syrup_rate || 0) : 0;
    const meds = data.items.reduce((a, i) => a + lineTotal(i), 0) + tabAmt + syrAmt;
    const fee = doctor ? Number(data.fee || 0) : 0;
    const discInput = Number(data.discount || 0);
    const discAmount = Math.min(fee + meds, discType === 'percent' ? Math.round(((fee + meds) * Math.min(discInput, 100)) / 100 * 100) / 100 : discInput);
    const total = Math.max(0, fee + meds - discAmount);

    const submit = (e) => {
        e.preventDefault();
        if (mode === 'token') {
            transform((d) => ({ customer_id: d.customer_id, patient_name: d.patient_name, patient_phone: d.patient_phone, patient_age: d.patient_age, patient_gender: d.patient_gender, doctor_id: d.doctor_id, fee: d.fee }));
            post(route('ph.clinic.token'));
        } else if (mode === 'checkout') {
            transform((d) => ({ ...d, items: [], discount: discAmount, med_tablets: d.med_tablet ? d.med_tablets : null, med_syrup_ml: d.med_syrup ? d.med_syrup_ml : null }));
            post(route('ph.clinic.complete', visit.id));
        } else {
            transform((d) => ({ ...d, doctor_id: '', fee: 0, discount: discAmount }));
            post(route('ph.clinic.store'));
        }
    };

    const patientCard = checkout ? (
        <Card title={<span className="flex items-center gap-2"><User className="h-4 w-4" /> Patient</span>}>
            <div className="flex flex-wrap items-center gap-4 rounded-xl bg-sky-50 px-4 py-3">
                <div className="grid h-14 w-14 place-items-center rounded-xl bg-slate-900 text-2xl font-extrabold text-white">{visit.token_no}</div>
                <div className="flex-1">
                    <div className="text-lg font-semibold text-slate-800">{visit.patient_name} {visit.customer?.code && <span className="text-xs text-slate-500">{visit.customer.code}</span>}</div>
                    <div className="text-sm text-slate-600">{[visit.patient_phone, visit.patient_age && `${visit.patient_age} yrs`, visit.patient_gender].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="text-right text-sm"><div className="text-xs text-slate-500">Seen by</div><div className="font-semibold">{visit.doctor?.name}</div></div>
            </div>
        </Card>
    ) : (
        <Card title={<span className="flex items-center gap-2"><User className="h-4 w-4" /> Patient{mode === 'counter' && <span className="text-xs font-normal text-slate-400">(optional)</span>}</span>}>
            {customer ? (
                <div className="flex items-center justify-between rounded-xl bg-sky-50 px-4 py-3">
                    <div>
                        <div className="font-semibold text-slate-800">{customer.name} <span className="text-xs text-slate-500">{customer.code}</span></div>
                        <div className="text-sm text-slate-600">{customer.phone} {customer.age ? `· ${customer.age} yrs` : ''} {customer.gender ? `· ${customer.gender}` : ''}</div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setData('customer_id', '')}>Change</Button>
                </div>
            ) : (
                <>
                    <div className="relative mb-4">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                        <input className="input pl-9" placeholder="Find returning patient by name, mobile or code" value={custTerm} onChange={(e) => setCustTerm(e.target.value)} />
                        {custMatches.length > 0 && (
                            <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                                {custMatches.map((c) => (
                                    <button type="button" key={c.id} onClick={() => { setData((f) => ({ ...f, customer_id: String(c.id), patient_age: c.age ?? '', patient_gender: c.gender ?? '' })); setCustTerm(''); }} className="flex w-full justify-between px-4 py-2 text-left text-sm hover:bg-slate-50">
                                        <span>{c.name} <span className="text-xs text-slate-400">{c.code}</span></span><span className="text-slate-500">{c.phone}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-4">
                        <Input className="sm:col-span-2" label="Patient name" value={data.patient_name} onChange={(e) => setData('patient_name', e.target.value)} error={errors.patient_name} />
                        <Input label="Mobile (for WhatsApp)" value={data.patient_phone} onChange={(e) => setData('patient_phone', e.target.value)} />
                        <div className="grid grid-cols-2 gap-2">
                            <Input label="Age" value={data.patient_age} onChange={(e) => setData('patient_age', e.target.value.replace(/\D/g, ''))} />
                            <Select label="Gender" value={data.patient_gender} onChange={(e) => setData('patient_gender', e.target.value)} placeholder="-" options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
                        </div>
                    </div>
                </>
            )}
        </Card>
    );

    const bill = (
        <Card title="Bill">
            <div className="space-y-2 text-sm">
                {doctor && <div className="flex justify-between"><span className="text-slate-600">Consultation fee</span><span>{fmt(fee)}</span></div>}
                {tabAmt > 0 && <div className="flex justify-between"><span className="text-slate-600">Tablets {data.med_tablets} × {Number(data.med_tablets_qty)}</span><span>{fmt(tabAmt)}</span></div>}
                {syrAmt > 0 && <div className="flex justify-between"><span className="text-slate-600">Syrup {data.med_syrup_ml} ML × {Number(data.med_syrup_qty)}</span><span>{fmt(syrAmt)}</span></div>}
                {meds - tabAmt - syrAmt > 0 && <div className="flex justify-between"><span className="text-slate-600">Medicine</span><span>{fmt(meds - tabAmt - syrAmt)}</span></div>}
                <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Discount</span>
                    <div className="flex items-center gap-1.5">
                        <div className="flex rounded-md bg-slate-100 p-0.5 text-xs font-bold">
                            {[['amount', 'Rs'], ['percent', '%']].map(([k, l]) => (
                                <button key={k} type="button" onClick={() => { if (discType !== k) { setDiscType(k); setData('discount', ''); } }} className={cx('min-w-8 rounded px-2 py-1', discType === k ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500')}>{l}</button>
                            ))}
                        </div>
                        <input className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right text-sm" value={data.discount} placeholder="0" onChange={(e) => setData('discount', e.target.value.replace(/[^0-9.]/g, ''))} />
                    </div>
                </div>
                {discType === 'percent' && discAmount > 0 && <div className="-mt-1 text-right text-xs text-emerald-700">{discInput}% off = {fmt(discAmount)}</div>}
                <div className="flex justify-between border-t border-slate-100 pt-2 text-2xl font-bold"><span>Total</span><span>{fmt(total)}</span></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
                {[['cash', 'Cash'], ['mobile', 'JazzCash / Easypaisa'], ['card', 'Card'], ['bank', 'Bank']].map(([k, l]) => (
                    <button type="button" key={k} onClick={() => setData('payment_method', k)} className={cx('rounded-lg border-2 px-2 py-2 text-xs font-semibold', data.payment_method === k ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-600')}>{l}</button>
                ))}
            </div>
            {(errors.paid_amount || errors.visit) && <p className="mt-2 text-sm text-rose-600">{errors.paid_amount || errors.visit}</p>}
        </Card>
    );

    const medicine = (
                    <Card title={<span className="flex items-center gap-2"><Pill className="h-4 w-4" /> Medicine (from clinic stock)</span>}>
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                            <input className="input pl-9" placeholder="Search medicine, potency or scan barcode" value={term} onChange={(e) => setTerm(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (matches[0]) add(matches[0]); } }} />
                            {matches.length > 0 && (
                                <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                                    {matches.map((p) => (
                                        <button type="button" key={p.id} onClick={() => add(p)} className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-slate-50">
                                            <span><span className="font-medium">{fullName(p)}</span> <span className="text-xs text-slate-400">{p.form}</span></span>
                                            <span className={cx('text-xs', Number(p.stock) > 0 ? 'text-emerald-600' : 'text-rose-600')}>
                                                {p.allow_loose ? `${qty(Number(p.stock) * Number(p.pack_size))} ${p.loose_unit}` : `${qty(p.stock)} in stock`}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        {errors.items && <p className="mt-2 text-sm text-rose-600">{errors.items}</p>}
                        <div className="mt-4 space-y-3">
                            {data.items.map((i) => {
                                const sizes = (settings.loose_sizes || []).filter((s) => s.unit === i.loose_unit);
                                const available = i.mode === 'loose' ? i.stock * i.pack_size : i.stock;
                                const asked = i.mode === 'loose' ? Number(i.loose_qty || 0) : Number(i.quantity || 0);
                                return (
                                    <div key={i.key} className="rounded-xl border border-slate-200 p-3">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <div className="font-semibold text-slate-800">{i.name}</div>
                                                <div className={cx('text-xs', asked > available ? 'font-semibold text-rose-600' : 'text-slate-500')}>Available {qty(available)} {i.mode === 'loose' ? i.loose_unit : 'pack(s)'}</div>
                                            </div>
                                            <div className="flex items-center gap-3"><span className="font-bold">{fmt(lineTotal(i))}</span><button type="button" onClick={() => setData('items', data.items.filter((x) => x.key !== i.key))}><Trash2 className="h-4 w-4 text-slate-400" /></button></div>
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            {i.allow_loose && (
                                                <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                                                    {['loose', 'pack'].map((m) => (
                                                        <button type="button" key={m} onClick={() => upd(i.key, { mode: m, unit_price: m === 'loose' ? i.loose_price : i.pack_price, quantity: m === 'pack' ? 1 : i.quantity })} className={cx('rounded-md px-2.5 py-1', i.mode === m ? 'bg-white shadow-xs' : 'text-slate-500')}>{m === 'loose' ? 'Loose' : 'Full pack'}</button>
                                                    ))}
                                                </div>
                                            )}
                                            {i.mode === 'loose' ? (
                                                <>
                                                    {sizes.map((s) => (
                                                        <button type="button" key={s.label} onClick={() => upd(i.key, { loose_qty: s.qty })} className={cx('rounded-full px-3 py-1 text-xs font-semibold', Number(i.loose_qty) === Number(s.qty) ? 'bg-sky-600 text-white' : 'bg-sky-50 text-sky-700')}>{s.label}</button>
                                                    ))}
                                                    <input className="input w-20 !py-1 text-sm" value={i.loose_qty} onChange={(e) => upd(i.key, { loose_qty: e.target.value.replace(/[^0-9.]/g, '') })} /> <span className="text-xs text-slate-500">{i.loose_unit} x</span>
                                                </>
                                            ) : (
                                                <><input className="input w-20 !py-1 text-sm" value={i.quantity} onChange={(e) => upd(i.key, { quantity: e.target.value.replace(/[^0-9.]/g, '') })} /> <span className="text-xs text-slate-500">pack x</span></>
                                            )}
                                            <input className="input w-24 !py-1 text-sm" value={i.unit_price} onChange={(e) => upd(i.key, { unit_price: e.target.value.replace(/[^0-9.]/g, '') })} />
                                            <span className="text-xs text-slate-500">per {i.mode === 'loose' ? i.loose_unit : 'pack'}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
    );

    return (
        <AppLayout title={checkout ? `Checkout token ${visit.token_no}` : 'Clinic desk'}>
            <PageHeader
                title={checkout ? `Checkout · Token #${visit.token_no}` : 'Clinic desk'}
                subtitle={checkout ? 'Doctor notes, prescription, medicines and the full bill when the patient leaves.' : `${branch.name} · issue a token when the patient arrives, bill at checkout`}
                back={checkout ? route('ph.clinic.create') : undefined}
            />
            <form onSubmit={submit} className="grid gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                    {patientCard}

                    {mode === 'token' && (
                        <Card title={<span className="flex items-center gap-2"><Stethoscope className="h-4 w-4" /> Doctor</span>}>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <Select className="sm:col-span-2" label="Send to" value={data.doctor_id} error={errors.doctor_id} onChange={(e) => { const d = doctors.find((x) => String(x.id) === e.target.value); setData((f) => ({ ...f, doctor_id: e.target.value, fee: d?.fee ?? 0 })); }}
                                    options={doctors.map((d) => ({ value: String(d.id), label: `${d.name}${d.qualification ? ` (${d.qualification})` : ''}` }))} />
                                <Input label="Consultation fee" value={data.fee} onChange={(e) => setData('fee', e.target.value.replace(/[^0-9.]/g, ''))} error={errors.fee} hint="Collected at checkout" />
                            </div>
                        </Card>
                    )}

                    {mode === 'checkout' && (
                        <Card title={<span className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4" /> Doctor's notes & prescription</span>}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Textarea label="Symptoms / complaint" value={data.complaint} onChange={(e) => setData('complaint', e.target.value)} />
                                <Textarea label="Doctor's notes" value={data.doctor_notes} onChange={(e) => setData('doctor_notes', e.target.value)} />
                                <Textarea label="Prescription & how to take" value={data.prescription} onChange={(e) => setData('prescription', e.target.value)} placeholder="e.g. 4 drops in water, 3 times a day" />
                                <Textarea label="Medicines to take / buy later" value={data.advice} onChange={(e) => setData('advice', e.target.value)} placeholder="e.g. After 10 days start Calc Phos 6X" />
                            </div>
                            <div className="mt-4 grid gap-4 sm:grid-cols-3">
                                <Input label="Consultation fee" value={data.fee} onChange={(e) => setData('fee', e.target.value.replace(/[^0-9.]/g, ''))} error={errors.fee} />
                                <div className="sm:col-span-2">
                                    <Input label="Next check-up (WhatsApp reminder)" type="date" value={data.follow_up_date} onChange={(e) => setData('follow_up_date', e.target.value)} error={errors.follow_up_date} />
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {[[3, '3 days'], [7, '1 week'], [15, '15 days'], [30, '1 month']].map(([n, l]) => (
                                            <button type="button" key={n} onClick={() => setData('follow_up_date', plusDays(n))} className={cx('rounded-full px-3 py-1 text-xs font-semibold', data.follow_up_date === plusDays(n) ? 'bg-sky-600 text-white' : 'bg-sky-50 text-sky-700')}><CalendarPlus className="mr-1 inline h-3 w-3" />{l}</button>
                                        ))}
                                        {data.follow_up_date && <button type="button" onClick={() => setData('follow_up_date', '')} className="px-2 text-xs text-slate-400">clear</button>}
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}

                    {mode === 'checkout' && (
                        <Card title={<span className="flex items-center gap-2"><Pill className="h-4 w-4" /> Medicines</span>}>
                            <p className="mb-4 text-xs text-slate-500">Loose medicine given at the clinic, no medicine name. Choose how much was given, how many packs / bottles and the rate. The amount is added to the bill with the consultation fee.</p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className={cx('rounded-xl border-2 p-4', data.med_tablet ? 'border-sky-500 bg-sky-50/50' : 'border-slate-200')}>
                                    <label className="flex items-center gap-2 font-semibold text-slate-800"><input type="checkbox" className="h-4 w-4" checked={data.med_tablet} onChange={(e) => setData((f) => ({ ...f, med_tablet: e.target.checked, med_tablets: e.target.checked ? (f.med_tablets || '1') : '' }))} /> Tablets</label>
                                    {data.med_tablet && (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {Array.from({ length: 10 }, (_, k) => String(k + 1)).map((v) => (
                                                <button type="button" key={v} onClick={() => setData('med_tablets', v)} className={cx('h-9 w-9 rounded-lg text-sm font-bold', data.med_tablets === v ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200')}>{v}</button>
                                            ))}
                                        </div>
                                    )}
                                    {data.med_tablet && <div className="mt-2 text-xs text-slate-500">{data.med_tablets} tablet{data.med_tablets === '1' ? '' : 's'}</div>}
                                    {data.med_tablet && (
                                        <div className="mt-3 grid grid-cols-3 items-end gap-2">
                                            <Input label="Packs" value={data.med_tablets_qty} onChange={(e) => setData('med_tablets_qty', e.target.value.replace(/[^0-9.]/g, ''))} />
                                            <Input label="Rate (Rs)" value={data.med_tablets_rate} placeholder="0" onChange={(e) => setData('med_tablets_rate', e.target.value.replace(/[^0-9.]/g, ''))} />
                                            <div className="pb-2 text-right text-sm font-bold">{fmt(tabAmt)}</div>
                                        </div>
                                    )}
                                </div>
                                <div className={cx('rounded-xl border-2 p-4', data.med_syrup ? 'border-sky-500 bg-sky-50/50' : 'border-slate-200')}>
                                    <label className="flex items-center gap-2 font-semibold text-slate-800"><input type="checkbox" className="h-4 w-4" checked={data.med_syrup} onChange={(e) => setData((f) => ({ ...f, med_syrup: e.target.checked, med_syrup_ml: e.target.checked ? (f.med_syrup_ml || '5') : '' }))} /> Syrup / liquid (ML)</label>
                                    {data.med_syrup && (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {Array.from({ length: 20 }, (_, k) => String((k + 1) * 5)).map((v) => (
                                                <button type="button" key={v} onClick={() => setData('med_syrup_ml', v)} className={cx('h-9 min-w-11 rounded-lg px-1.5 text-sm font-bold', data.med_syrup_ml === v ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200')}>{v}</button>
                                            ))}
                                        </div>
                                    )}
                                    {data.med_syrup && <div className="mt-2 text-xs text-slate-500">{data.med_syrup_ml} ML</div>}
                                    {data.med_syrup && (
                                        <div className="mt-3 grid grid-cols-3 items-end gap-2">
                                            <Input label="Bottles" value={data.med_syrup_qty} onChange={(e) => setData('med_syrup_qty', e.target.value.replace(/[^0-9.]/g, ''))} />
                                            <Input label="Rate (Rs)" value={data.med_syrup_rate} placeholder="0" onChange={(e) => setData('med_syrup_rate', e.target.value.replace(/[^0-9.]/g, ''))} />
                                            <div className="pb-2 text-right text-sm font-bold">{fmt(syrAmt)}</div>
                                        </div>
                                    )}
                                </div>
                            </div>
                            {(errors.med_tablets || errors.med_syrup_ml) && <p className="mt-2 text-sm text-rose-600">{errors.med_tablets || errors.med_syrup_ml}</p>}
                        </Card>
                    )}
                </div>

                <div>
                    <div className="sticky top-20 space-y-6">
                        {mode === 'token' ? (
                            <>
                                <Card>
                                    <p className="text-sm text-slate-600">The token slip prints the patient's details, the doctor's name and a big token number. Fee and medicine are billed at checkout.</p>
                                    <Button type="submit" size="lg" className="mt-4 w-full" icon={Ticket} loading={processing} disabled={!data.doctor_id || (!data.customer_id && !data.patient_name.trim())}>Issue token & print</Button>
                                </Card>
                                <Queue waiting={waiting} />
                            </>
                        ) : (
                            <>
                                {bill}
                                <Button type="submit" size="lg" className="w-full" icon={Printer} loading={processing} disabled={mode === 'counter' && !data.items.length}>
                                    {checkout ? 'Save bill & print' : 'Save & print bill'}
                                </Button>
                                {checkout && <Queue waiting={waiting} current={visit.id} />}
                            </>
                        )}
                    </div>
                </div>
            </form>
        </AppLayout>
    );
}

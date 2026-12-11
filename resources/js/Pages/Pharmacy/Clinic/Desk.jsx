import { useForm } from '@inertiajs/react';
import { Stethoscope, Search, Trash2, User, Pill, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, PageHeader, Select, Textarea, cx } from '@/Components/ui';
import { qty, useCurrency } from '@/lib/format';

const fullName = (p) => [p.name, p.potency].filter(Boolean).join(' ');

export default function ClinicDesk({ branch, doctors, myDoctorId, customers, products, settings }) {
    const fmt = useCurrency();
    const [term, setTerm] = useState('');
    const [custTerm, setCustTerm] = useState('');
    const firstDoc = myDoctorId ?? doctors[0]?.id ?? '';
    const { data, setData, post, processing, errors } = useForm({
        customer_id: '', patient_name: '', patient_phone: '', patient_age: '', patient_gender: '',
        doctor_id: firstDoc ? String(firstDoc) : '', fee: doctors.find((d) => d.id === firstDoc)?.fee ?? 0,
        complaint: '', prescription: '', items: [], discount: '', payment_method: 'cash',
    });
    const doctor = doctors.find((d) => String(d.id) === String(data.doctor_id));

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
    const meds = data.items.reduce((a, i) => a + lineTotal(i), 0);
    const fee = doctor ? Number(data.fee || 0) : 0;
    const total = Math.max(0, fee + meds - Number(data.discount || 0));
    const docPct = doctor ? (doctor.share_percent ?? settings.doctor_share_percent) : 0;
    const shopPct = doctor ? 100 - docPct : Number(settings.counter_shop_percent);

    const submit = (e) => {
        e.preventDefault();
        post(route('ph.clinic.store'), {
            transform: undefined,
        });
    };

    return (
        <AppLayout title="Clinic desk">
            <PageHeader title="Clinic desk" subtitle={`${branch.name} · new patient visit or counter sale of loose medicine`} />
            <form onSubmit={submit} className="grid gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                    <Card title={<span className="flex items-center gap-2"><User className="h-4 w-4" /> Patient</span>}>
                        {customer ? (
                            <div className="flex items-center justify-between rounded-xl bg-sky-50 px-4 py-3">
                                <div>
                                    <div className="font-semibold text-slate-800">{customer.name} <span className="text-xs text-slate-500">{customer.code}</span></div>
                                    <div className="text-sm text-slate-600">{customer.phone} {customer.age ? `· ${customer.age} yrs` : ''}</div>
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
                                                <button type="button" key={c.id} onClick={() => { setData('customer_id', String(c.id)); setCustTerm(''); }} className="flex w-full justify-between px-4 py-2 text-left text-sm hover:bg-slate-50">
                                                    <span>{c.name} <span className="text-xs text-slate-400">{c.code}</span></span><span className="text-slate-500">{c.phone}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-4">
                                    <Input className="sm:col-span-2" label="New patient name" value={data.patient_name} onChange={(e) => setData('patient_name', e.target.value)} error={errors.patient_name} />
                                    <Input label="Mobile (saves patient)" value={data.patient_phone} onChange={(e) => setData('patient_phone', e.target.value)} />
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input label="Age" value={data.patient_age} onChange={(e) => setData('patient_age', e.target.value.replace(/\D/g, ''))} />
                                        <Select label="Gender" value={data.patient_gender} onChange={(e) => setData('patient_gender', e.target.value)} placeholder="-" options={[{ value: 'male', label: 'M' }, { value: 'female', label: 'F' }]} />
                                    </div>
                                </div>
                            </>
                        )}
                    </Card>

                    <Card title={<span className="flex items-center gap-2"><Stethoscope className="h-4 w-4" /> Doctor & consultation</span>}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Select label="Seen by" value={data.doctor_id} onChange={(e) => { const d = doctors.find((x) => String(x.id) === e.target.value); setData((f) => ({ ...f, doctor_id: e.target.value, fee: d?.fee ?? 0 })); }}
                                options={[...doctors.map((d) => ({ value: String(d.id), label: `${d.name} (${d.qualification ?? ''})` })), { value: '', label: 'No doctor (counter / loose sale)' }]} />
                            <Input label="Consultation fee" value={doctor ? data.fee : 0} disabled={!doctor} onChange={(e) => setData('fee', e.target.value.replace(/[^0-9.]/g, ''))} error={errors.fee} />
                            <div className="flex items-end"><Badge color={doctor ? 'blue' : 'gray'}>{doctor ? 'Consultation' : 'Counter sale'}</Badge></div>
                            {doctor && (
                                <>
                                    <Textarea className="sm:col-span-3" label="Complaint / symptoms" value={data.complaint} onChange={(e) => setData('complaint', e.target.value)} />
                                    <Textarea className="sm:col-span-3" label="Prescription & advice (printed on the slip)" value={data.prescription} onChange={(e) => setData('prescription', e.target.value)} />
                                </>
                            )}
                        </div>
                    </Card>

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
                </div>

                <div>
                    <div className="sticky top-20 space-y-6">
                        <Card title="Bill">
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between"><span className="text-slate-600">Consultation fee</span><span>{fmt(fee)}</span></div>
                                <div className="flex justify-between"><span className="text-slate-600">Medicine</span><span>{fmt(meds)}</span></div>
                                <div className="flex items-center justify-between"><span className="text-slate-600">Discount</span><input className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right text-sm" value={data.discount} placeholder="0" onChange={(e) => setData('discount', e.target.value.replace(/[^0-9.]/g, ''))} /></div>
                                <div className="flex justify-between border-t border-slate-100 pt-2 text-2xl font-bold"><span>Total</span><span>{fmt(total)}</span></div>
                            </div>
                            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">
                                <div className="mb-1 font-semibold text-slate-600 uppercase">Auto split</div>
                                {doctor ? (
                                    <>
                                        <div className="flex justify-between"><span>{doctor.name} ({docPct}%)</span><span className="font-semibold">{fmt((total * docPct) / 100)}</span></div>
                                        <div className="flex justify-between"><span>Shop ({shopPct}%)</span><span className="font-semibold">{fmt((total * shopPct) / 100)}</span></div>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex justify-between"><span>Shop ({shopPct}%)</span><span className="font-semibold">{fmt((total * shopPct) / 100)}</span></div>
                                        <div className="flex justify-between"><span>Clinic ({100 - shopPct}%)</span><span className="font-semibold">{fmt((total * (100 - shopPct)) / 100)}</span></div>
                                    </>
                                )}
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2">
                                {[['cash', 'Cash'], ['mobile', 'JazzCash / Easypaisa'], ['card', 'Card'], ['bank', 'Bank']].map(([k, l]) => (
                                    <button type="button" key={k} onClick={() => setData('payment_method', k)} className={cx('rounded-lg border-2 px-2 py-2 text-xs font-semibold', data.payment_method === k ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-600')}>{l}</button>
                                ))}
                            </div>
                            {errors.paid_amount && <p className="mt-2 text-sm text-rose-600">{errors.paid_amount}</p>}
                        </Card>
                        <Button type="submit" size="lg" className="w-full" icon={Printer} loading={processing} disabled={!doctor && !data.items.length}>Save & print slip</Button>
                    </div>
                </div>
            </form>
        </AppLayout>
    );
}

import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft, Search, Trash2, User, Gem, Recycle, Plus, Loader2, ChevronDown, ChevronUp, Banknote, CreditCard, Landmark, Smartphone, FileText, AlertTriangle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import Flash from '@/Components/Flash';
import RateStrip from '@/Components/RateStrip';
import WeightInput from '@/Components/WeightInput';
import { ScanButton, ScannerModal } from '@/Components/Scanner';
import { Badge, Button, Input, Modal, Select, cx } from '@/Components/ui';
import { dateTime, grams, useCurrency } from '@/lib/format';

const METHODS = [
    { value: 'cash', label: 'Cash', icon: Banknote },
    { value: 'card', label: 'Card', icon: CreditCard },
    { value: 'bank', label: 'Bank transfer', icon: Landmark },
    { value: 'mobile', label: 'JazzCash / Easypaisa', icon: Smartphone },
    { value: 'cheque', label: 'Cheque', icon: FileText },
];
const PRICING = { fine: 'Fine gold x 24K rate', karat: 'Alloy x karat rate', metals: 'Gold + silver separately' };
const uuid = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function JewelleryPos({ categories, customers, items: initial, rateHistory, pricingMethod, canPrice, canRate, canOldGold, units }) {
    const { tenant, auth } = usePage().props;
    const fmt = useCurrency();
    const [items, setItems] = useState(initial);
    const [term, setTerm] = useState('');
    const [category, setCategory] = useState('');
    const [loading, setLoading] = useState(false);
    const [cart, setCart] = useState([]);
    const [open, setOpen] = useState(null);
    const [customerId, setCustomerId] = useState('');
    const [credit, setCredit] = useState(0);
    const [useCredit, setUseCredit] = useState('');
    const [oldGold, setOldGold] = useState([]);
    const [ogOpen, setOgOpen] = useState(false);
    const [og, setOg] = useState({ description: '', gross_weight: { value: '', unit: 'g' }, stone_deduction: { value: '', unit: 'g' }, karat: '21K', tested_purity: '', deduction_percent: tenant.settings.old_gold_deduction_percent ?? 2 });
    const [discount, setDiscount] = useState('');
    const [rateId, setRateId] = useState('');
    const [manualRate, setManualRate] = useState('');
    const [method, setMethod] = useState(pricingMethod);
    const [payments, setPayments] = useState([{ method: 'cash', amount: '' }]);
    const [refundSettlement, setRefundSettlement] = useState('cash');
    const [quote, setQuote] = useState(null);
    const [quoteError, setQuoteError] = useState(null);
    const [quoting, setQuoting] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [scan, setScan] = useState(false);
    const [notice, setNotice] = useState(null);
    const requestId = useRef(uuid());
    const first = useRef(true);
    const searchRef = useRef(null);

    const flash = (text, warn = false) => {
        setNotice({ text, warn });
        setTimeout(() => setNotice(null), 2200);
    };

    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const t = setTimeout(async () => {
            setLoading(true);
            const { data } = await axios.get(route('jw.pos.lookup'), { params: { q: term, category } });
            setItems(data.items);
            setLoading(false);
        }, 250);
        return () => clearTimeout(t);
    }, [term, category]);

    useEffect(() => {
        setUseCredit('');
        if (!customerId) return setCredit(0);
        axios.get(route('jw.pos.customer', customerId)).then(({ data }) => setCredit(Math.max(0, -Number(data.balance))));
    }, [customerId]);

    const payload = () => ({
        customer_id: customerId || null,
        rate_id: rateId || null,
        manual_rate_sell: manualRate || null,
        pricing_method: method,
        items: cart.map((c) => ({ id: c.id, overrides: c.overrides })),
        discount: discount || 0,
        old_gold: oldGold,
        use_credit: useCredit || 0,
        payments: payments.filter((p) => Number(p.amount) > 0),
        refund_settlement: refundSettlement,
        request_id: requestId.current,
    });

    const key = JSON.stringify(payload());
    useEffect(() => {
        if (!cart.length) {
            setQuote(null);
            setQuoteError(null);
            return;
        }
        setQuoting(true);
        const t = setTimeout(async () => {
            try {
                const { data } = await axios.post(route('jw.pos.quote'), payload());
                setQuote(data);
                setQuoteError(null);
            } catch (e) {
                const errs = e.response?.data?.errors;
                setQuoteError(errs ? Object.values(errs).flat().join(' ') : 'Could not calculate the bill.');
            } finally {
                setQuoting(false);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [key]);

    const add = (it) => {
        if (cart.find((c) => c.id === it.id)) return flash(`${it.item_code} is already on the bill`, true);
        setCart((c) => [...c, { ...it, overrides: {} }]);
        flash(`Added ${it.item_code}`);
    };
    const remove = (id) => setCart((c) => c.filter((x) => x.id !== id));
    const setOv = (id, k, v) => setCart((c) => c.map((x) => (x.id === id ? { ...x, overrides: { ...x.overrides, [k]: v } } : x)));

    const lookup = async (code) => {
        const { data } = await axios.get(route('jw.pos.lookup'), { params: { q: code, exact: 1 } });
        if (data.item) {
            add(data.item);
            return true;
        }
        return false;
    };
    const onEnter = async (e) => {
        if (e.key !== 'Enter' || !term.trim()) return;
        if (await lookup(term.trim())) setTerm('');
        else if (items.length === 1) {
            add(items[0]);
            setTerm('');
        } else flash('No piece with that code', true);
    };

    const line = (id) => quote?.lines?.find((l) => Number(l.id) === Number(id));
    const payable = Number(quote?.payable ?? 0);
    const paid = payments.reduce((a, p) => a + (Number(p.amount) || 0), 0);

    const fillRemaining = (idx) => {
        const others = payments.reduce((a, p, i) => (i === idx ? a : a + (Number(p.amount) || 0)), 0);
        setPayments(payments.map((p, i) => (i === idx ? { ...p, amount: String(Math.max(0, payable - others)) } : p)));
    };

    const addOldGold = () => {
        if (!Number(og.gross_weight?.value) && !Number(og.gross_weight?.tola)) return;
        setOldGold([...oldGold, og]);
        setOg({ ...og, description: '', gross_weight: { value: '', unit: og.gross_weight.unit ?? 'g' }, stone_deduction: { value: '', unit: 'g' }, tested_purity: '' });
        setOgOpen(false);
    };

    const complete = async () => {
        setSubmitting(true);
        try {
            const { data } = await axios.post(route('jw.pos.store'), payload());
            requestId.current = uuid();
            router.visit(data.url);
        } catch (e) {
            const errs = e.response?.data?.errors;
            setQuoteError(errs ? Object.values(errs).flat().join(' ') : e.response?.data?.message || 'Could not complete the sale.');
            setSubmitting(false);
        }
    };

    const needsCustomer = quote && ((Number(quote.balance) > 0) || (Number(quote.refund_due) > 0 && refundSettlement === 'credit')) && !customerId;
    const canComplete = quote && !quoteError && !needsCustomer && !submitting && !quoting;

    return (
        <div className="flex h-screen flex-col bg-slate-100">
            <Head title="Jewellery POS" />
            <Flash />
            <header className="flex h-14 shrink-0 items-center gap-3 bg-slate-900 px-4 text-white">
                <Link href={route('dashboard')} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white">
                    <ArrowLeft className="h-4 w-4" /> Back
                </Link>
                <div className="h-6 w-px bg-white/15" />
                <div className="text-sm"><span className="font-semibold">{tenant.name}</span><span className="text-slate-400"> · {tenant.branch?.name}</span></div>
                <div className="ml-auto text-xs text-slate-300">Cashier: {auth.user.name}</div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                <section className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                    <RateStrip compact />
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-3 left-3.5 h-5 w-5 text-slate-400" />
                            <input ref={searchRef} autoFocus className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-11 text-base shadow-xs focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none" placeholder="Scan tag or search item code, name, design..." value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={onEnter} />
                            {loading && <Loader2 className="absolute top-3 right-3.5 h-5 w-5 animate-spin text-slate-400" />}
                        </div>
                        <ScanButton onClick={() => setScan(true)} className="!py-2.5" />
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                        {[{ id: '', name: 'All' }, ...categories].map((c) => (
                            <button key={c.id} onClick={() => setCategory(String(c.id))} className={cx('rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap', String(category) === String(c.id) ? 'bg-amber-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50')}>
                                {c.name}
                            </button>
                        ))}
                    </div>
                    <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto pb-4 sm:grid-cols-3 xl:grid-cols-4">
                        {items.map((it) => {
                            const inCart = cart.some((c) => c.id === it.id);
                            return (
                                <button key={it.id} onClick={() => add(it)} className={cx('flex flex-col overflow-hidden rounded-xl border bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md', inCart ? 'border-amber-500 ring-2 ring-amber-500/30' : 'border-slate-200')}>
                                    <div className="grid h-24 place-items-center bg-gradient-to-br from-amber-50 to-yellow-100">
                                        {it.photo ? <img src={it.photo} className="h-full w-full object-cover" alt="" /> : <Gem className="h-8 w-8 text-amber-300" />}
                                    </div>
                                    <div className="p-2.5">
                                        <div className="flex items-center justify-between"><span className="font-mono text-[11px] font-semibold text-slate-500">{it.item_code}</span><Badge color="yellow">{it.karat}</Badge></div>
                                        <div className="mt-0.5 line-clamp-1 text-sm font-medium text-slate-800">{it.name}</div>
                                        <div className="text-[11px] text-slate-500">{grams(it.gross_weight)} · {grams(it.fine_gold_weight)} fine</div>
                                        <div className="mt-1 font-bold text-amber-700">{fmt(it.price)}</div>
                                        {it.status === 'reserved' && <Badge color="blue">Reserved</Badge>}
                                    </div>
                                </button>
                            );
                        })}
                        {!items.length && <div className="col-span-full py-16 text-center text-slate-500">No available pieces match.</div>}
                    </div>
                </section>

                <aside className="flex max-h-[60vh] w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:max-h-none lg:w-[460px] lg:border-t-0 lg:border-l">
                    <div className="space-y-2 border-b border-slate-100 p-4">
                        <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-slate-400" />
                            <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                                <option value="">Walk-in customer</option>
                                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <select className="input text-xs" value={rateId} onChange={(e) => setRateId(e.target.value)} title="Rate used for this bill">
                                <option value="">Today's rate</option>
                                {rateHistory.map((r) => <option key={r.id} value={r.id}>{dateTime(r.effective_at)} · {fmt(r.gold24_sell_tola)}</option>)}
                            </select>
                            <select className="input text-xs" value={method} onChange={(e) => setMethod(e.target.value)} title="Pricing method">
                                {Object.entries(PRICING).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                            </select>
                        </div>
                        {canRate && (
                            <input className="input text-xs" placeholder="Manual 24K rate per tola for this bill (optional)" value={manualRate} onChange={(e) => setManualRate(e.target.value.replace(/[^0-9.]/g, ''))} />
                        )}
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {!cart.length ? (
                            <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-400">
                                <Gem className="mb-3 h-10 w-10" />
                                <p className="font-medium text-slate-500">No pieces on the bill</p>
                                <p className="mt-1 text-sm">Scan the tag or tap a piece to add it.</p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-100">
                                {cart.map((c) => {
                                    const l = line(c.id);
                                    const expanded = open === c.id;
                                    return (
                                        <li key={c.id} className="px-4 py-3">
                                            <div className="flex items-start gap-3">
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-sm font-semibold text-slate-800">{c.item_code} · {c.name}</div>
                                                    <div className="text-xs text-slate-500">{c.karat} · {grams(c.gross_weight)} gross · {grams(c.fine_gold_weight)} fine</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="font-bold text-slate-900">{l ? fmt(l.line_total) : '...'}</div>
                                                    {l?.overridden && <Badge color="purple">Override</Badge>}
                                                </div>
                                                <button className="text-slate-300 hover:text-rose-500" onClick={() => remove(c.id)}><Trash2 className="h-4 w-4" /></button>
                                            </div>
                                            <button className="mt-1 flex items-center gap-1 text-xs font-semibold text-brand-600" onClick={() => setOpen(expanded ? null : c.id)}>
                                                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />} Price breakdown
                                            </button>
                                            {expanded && l && (
                                                <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
                                                    <div className="flex justify-between"><span>Gold {grams(l.gold_weight)} x {fmt(l.rate_per_gram)}/g</span><span>{fmt(l.metal_value)}</span></div>
                                                    <div className="flex justify-between"><span>Making ({l.making_type.replace('_', ' ')})</span><span>{fmt(l.making_charge)}</span></div>
                                                    <div className="flex justify-between"><span>Wastage {grams(l.wastage_weight)}</span><span>{fmt(l.wastage_charge)}</span></div>
                                                    <div className="flex justify-between"><span>Stones / other</span><span>{fmt(Number(l.stone_charges) + Number(l.other_charges))}</span></div>
                                                    {Number(l.discount) > 0 && <div className="flex justify-between text-rose-600"><span>Discount</span><span>-{fmt(l.discount)}</span></div>}
                                                    {Number(l.tax) > 0 && <div className="flex justify-between"><span>Tax</span><span>{fmt(l.tax)}</span></div>}
                                                    {canPrice && (
                                                        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2">
                                                            <label className="col-span-1">Making
                                                                <div className="flex gap-1">
                                                                    <select className="input !px-1 !py-1 text-xs" value={c.overrides.making_type ?? c.making_type} onChange={(e) => setOv(c.id, 'making_type', e.target.value)}>
                                                                        <option value="per_gram">/g</option><option value="percent">%</option><option value="fixed">Fixed</option><option value="per_piece">/pc</option>
                                                                    </select>
                                                                    <input className="input !py-1 text-xs" value={c.overrides.making_value ?? c.making_value} onChange={(e) => setOv(c.id, 'making_value', e.target.value)} />
                                                                </div>
                                                            </label>
                                                            <label>Wastage %<input className="input !py-1 text-xs" value={c.overrides.wastage_value ?? c.wastage_value} onChange={(e) => setOv(c.id, 'wastage_value', e.target.value)} /></label>
                                                            <label>Discount<input className="input !py-1 text-xs" value={c.overrides.discount ?? ''} onChange={(e) => setOv(c.id, 'discount', e.target.value)} /></label>
                                                            <label>Final price<input className="input !py-1 text-xs" placeholder="optional" value={c.overrides.final_price ?? ''} onChange={(e) => setOv(c.id, 'final_price', e.target.value)} /></label>
                                                            <label className="col-span-2">Reason (required for discount or price change)<input className="input !py-1 text-xs" value={c.overrides.reason ?? ''} onChange={(e) => setOv(c.id, 'reason', e.target.value)} /></label>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}

                        {cart.length > 0 && (
                            <div className="space-y-3 border-t border-slate-100 p-4">
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Recycle className="h-4 w-4 text-amber-600" /> Old gold exchange</span>
                                    {canOldGold && <Button size="sm" variant="soft" icon={Plus} onClick={() => setOgOpen(true)}>Add old gold</Button>}
                                </div>
                                {oldGold.map((o, i) => {
                                    const q = quote?.old_gold?.[i];
                                    return (
                                        <div key={i} className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs">
                                            <div>
                                                <div className="font-semibold text-amber-900">{o.description || 'Old gold'} · {o.karat || `${o.tested_purity}%`}</div>
                                                {q && <div className="text-amber-800">{grams(q.net_weight)} net · {grams(q.fine_gold_weight)} fine @ {fmt(q.buy_rate_per_gram)}/g · less {fmt(q.deduction_amount)}</div>}
                                            </div>
                                            <div className="flex items-center gap-2"><span className="font-bold">-{q ? fmt(q.final_amount) : '...'}</span><button onClick={() => setOldGold(oldGold.filter((_, k) => k !== i))}><Trash2 className="h-3.5 w-3.5 text-slate-400" /></button></div>
                                        </div>
                                    );
                                })}
                                {credit > 0 && (
                                    <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                                        <span>Customer credit available {fmt(credit)}</span>
                                        <input className="input w-28 !py-1 text-xs" placeholder="Use amount" value={useCredit} onChange={(e) => setUseCredit(e.target.value.replace(/[^0-9.]/g, ''))} />
                                    </div>
                                )}
                                {canPrice && (
                                    <div className="flex items-center justify-between text-sm text-slate-600">
                                        <span>Invoice discount</span>
                                        <input className="w-28 rounded-md border border-slate-300 px-2 py-1 text-right text-sm" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^0-9.]/g, ''))} />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="border-t border-slate-200 bg-slate-50 p-4">
                        {quote && (
                            <div className="space-y-1 text-sm">
                                <div className="flex justify-between text-slate-600"><span>Items ({cart.length})</span><span>{fmt(quote.items_total)}</span></div>
                                {Number(quote.discount) > 0 && <div className="flex justify-between text-rose-600"><span>Discount</span><span>-{fmt(quote.discount)}</span></div>}
                                {Number(quote.old_gold_total) > 0 && <div className="flex justify-between text-amber-700"><span>Old gold credit</span><span>-{fmt(quote.old_gold_total)}</span></div>}
                                {Number(quote.credit_used) > 0 && <div className="flex justify-between text-emerald-700"><span>Store credit used</span><span>-{fmt(quote.credit_used)}</span></div>}
                                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-xl font-bold text-slate-900">
                                    <span>{payable < 0 ? 'Pay to customer' : 'Payable'}</span><span>{fmt(Math.abs(payable))}</span>
                                </div>
                            </div>
                        )}

                        {quote && payable > 0 && (
                            <div className="mt-3 space-y-2">
                                {payments.map((p, i) => (
                                    <div key={i} className="flex gap-2">
                                        <select className="input w-40 !py-1.5 text-sm" value={p.method} onChange={(e) => setPayments(payments.map((x, k) => (k === i ? { ...x, method: e.target.value } : x)))}>
                                            {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                                        </select>
                                        <input className="input !py-1.5" placeholder="Amount" value={p.amount} onChange={(e) => setPayments(payments.map((x, k) => (k === i ? { ...x, amount: e.target.value.replace(/[^0-9.]/g, '') } : x)))} />
                                        <button className="rounded-lg px-2 text-xs font-semibold text-brand-600 hover:bg-brand-50" onClick={() => fillRemaining(i)}>Full</button>
                                        {payments.length > 1 && <button onClick={() => setPayments(payments.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4 text-slate-400" /></button>}
                                    </div>
                                ))}
                                <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setPayments([...payments, { method: 'bank', amount: '' }])}>+ Split payment</button>
                                <div className="flex justify-between text-sm">
                                    <span className="text-slate-500">{paid > payable ? 'Change to return' : 'Balance on account'}</span>
                                    <span className={cx('font-semibold', paid > payable ? 'text-emerald-700' : paid < payable ? 'text-amber-700' : 'text-slate-700')}>{fmt(Math.abs(payable - paid))}</span>
                                </div>
                            </div>
                        )}
                        {quote && payable < 0 && (
                            <div className="mt-3 flex gap-2">
                                {[['cash', 'Pay cash now'], ['credit', 'Keep as customer credit']].map(([k, l]) => (
                                    <button key={k} onClick={() => setRefundSettlement(k)} className={cx('flex-1 rounded-lg border-2 px-2 py-2 text-xs font-semibold', refundSettlement === k ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600')}>{l}</button>
                                ))}
                            </div>
                        )}

                        {(quoteError || needsCustomer) && (
                            <p className="mt-3 flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700"><AlertTriangle className="h-4 w-4 shrink-0" />{quoteError || 'Select a customer to leave a balance or keep credit on account.'}</p>
                        )}
                        <div className="mt-3 grid grid-cols-3 gap-2">
                            <Button variant="secondary" disabled={!cart.length} onClick={() => { setCart([]); setOldGold([]); setDiscount(''); setPayments([{ method: 'cash', amount: '' }]); }}>Clear</Button>
                            <Button variant="success" size="lg" className="col-span-2" disabled={!canComplete} loading={submitting || quoting} onClick={complete}>Complete sale</Button>
                        </div>
                    </div>
                </aside>
            </div>

            {notice && <div className={cx('fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-medium text-white shadow-lg', notice.warn ? 'bg-amber-600' : 'bg-slate-900')}>{notice.text}</div>}

            <ScannerModal open={scan} onClose={() => setScan(false)} onDetected={async (code) => { if (!(await lookup(code))) flash(`No piece for ${code}`, true); }} />

            <Modal open={ogOpen} onClose={() => setOgOpen(false)} title="Old gold taken in exchange" size="md">
                <div className="space-y-4">
                    <Input label="Description" value={og.description} onChange={(e) => setOg({ ...og, description: e.target.value })} placeholder="e.g. Old bangle, broken chain" />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <WeightInput label="Gross weight" units={units} value={og.gross_weight} onChange={(v) => setOg({ ...og, gross_weight: v })} />
                        <WeightInput label="Stone / non-gold deduction" units={units} value={og.stone_deduction} onChange={(v) => setOg({ ...og, stone_deduction: v })} />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Select label="Karat" value={og.karat} onChange={(e) => setOg({ ...og, karat: e.target.value })} options={['24K', '22K', '21K', '20K', '18K', '14K'].map((k) => ({ value: k, label: k }))} />
                        <Input label="Tested purity %" value={og.tested_purity} onChange={(e) => setOg({ ...og, tested_purity: e.target.value })} placeholder="from karat" />
                        <Input label="Deduction %" value={og.deduction_percent} onChange={(e) => setOg({ ...og, deduction_percent: e.target.value })} />
                    </div>
                    <p className="text-xs text-slate-500">Valued at the 24K buying rate on fine gold weight. The value appears on the bill right after you add it.</p>
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOgOpen(false)}>Cancel</Button><Button onClick={addOldGold}>Add to bill</Button></div>
                </div>
            </Modal>
        </div>
    );
}

import { Head, Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft, Search, Minus, Plus, Trash2, User, Banknote, CreditCard, Smartphone, Landmark, ShoppingCart, Printer, CheckCircle2, Package, Percent, Loader2, MessageCircle, Droplets, Store,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import Flash from '@/Components/Flash';
import Receipt, { printReceipt } from '@/Components/Receipt';
import { ScanButton, ScannerModal } from '@/Components/Scanner';
import { Button, Modal, cx } from '@/Components/ui';
import { qty, useCurrency, usePermissions } from '@/lib/format';
import { saleMessage, waLink } from '@/lib/whatsapp';
import { router } from '@inertiajs/react';

const METHODS = [
    { value: 'cash', label: 'Cash', icon: Banknote },
    { value: 'card', label: 'Card', icon: CreditCard },
    { value: 'mobile', label: 'Wallet payment', icon: Smartphone },
    { value: 'bank', label: 'Bank transfer', icon: Landmark },
];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function Pos({ categories, customers, products: initial, pharmacy = null }) {
    const { tenant, auth } = usePage().props;
    const fmt = useCurrency();
    const [products, setProducts] = useState(initial);
    const [term, setTerm] = useState('');
    const [category, setCategory] = useState('');
    const [loading, setLoading] = useState(false);
    const [cart, setCart] = useState([]);
    const [customerId, setCustomerId] = useState('');
    const [discount, setDiscount] = useState('');
    const [discType, setDiscType] = useState('amount'); // amount (Rs) or percent (%)
    const [autoFilled, setAutoFilled] = useState(false);
    const resetDiscount = () => { setDiscount(''); setDiscType('amount'); setAutoFilled(false); };
    const [payOpen, setPayOpen] = useState(false);
    const [method, setMethod] = useState('cash');
    const [tendered, setTendered] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [scan, setScan] = useState(false);
    const [notice, setNotice] = useState(null);
    const [looseFor, setLooseFor] = useState(null);
    const [looseQty, setLooseQty] = useState('');
    const [market, setMarket] = useState(null);
    const [marketErr, setMarketErr] = useState(null);
    const [marketBusy, setMarketBusy] = useState(false);
    const sym = tenant.settings?.currency_symbol ?? '$';
    const customer = customers.find((c) => String(c.id) === String(customerId));
    const pickCustomer = (id) => {
        setCustomerId(id);
        const c = customers.find((x) => String(x.id) === String(id));
        if (c && Number(c.discount_percent) > 0) {
            setDiscType('percent');
            setDiscount(String(Number(c.discount_percent)));
            setAutoFilled(true);
        } else if (autoFilled) {
            resetDiscount();
        }
    };
    const searchRef = useRef(null);
    const first = useRef(true);

    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const t = setTimeout(async () => {
            setLoading(true);
            const { data } = await axios.get(route('pos.lookup'), { params: { q: term, category } });
            setProducts(data.products);
            setLoading(false);
        }, 250);
        return () => clearTimeout(t);
    }, [term, category]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
            }
            if (e.key === 'F9' && cart.length) {
                e.preventDefault();
                openPay();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const flash = (text, type = 'ok') => {
        setNotice({ text, type });
        setTimeout(() => setNotice(null), 1800);
    };

    const label = (p) => [p.name, p.potency].filter(Boolean).join(' ');
    const can = usePermissions();
    // rate can be changed on the bill; with product rights it can also be saved as the new rate
    const setRate = (key, v) => setCart((c) => c.map((i) => (i.key === key ? { ...i, orig_price: i.orig_price ?? i.unit_price, unit_price: v.replace(/[^0-9.]/g, '').slice(0, 10) } : i)));
    const fixRate = (key) => setCart((c) => c.map((i) => (i.key === key ? { ...i, unit_price: Number(i.unit_price) || 0 } : i)));
    const saveRate = async (i) => {
        try {
            await axios.post(route('ph.pos.price'), { product_id: i.product_id, price: Number(i.unit_price) || 0, mode: i.mode === 'loose' ? 'loose' : 'pack' });
            setCart((c) => c.map((x) => (x.key === i.key ? { ...x, orig_price: undefined } : x)));
            setProducts((list) => list.map((x) => (x.id === i.product_id ? { ...x, [i.mode === 'loose' ? 'loose_price' : 'price']: Number(i.unit_price) } : x)));
            flash('New rate saved for this item');
        } catch (e) {
            flash(e.response?.data?.message || 'Could not save the rate', 'error');
        }
    };
    const catDisc = () => ''; // category % is the purchase discount (sets cost), not a customer discount
    const lineDiscPayload = (i) => (i.dtype === 'amt' ? { discount_amount: Number(i.disc) || 0 } : { discount_percent: Number(i.disc) || 0 });

    const add = (p) => {
        const key = `${p.id}:pack`;
        setCart((c) => {
            const found = c.find((i) => i.key === key);
            const usedLoose = c.filter((i) => i.product_id === p.id && i.mode === 'loose').reduce((a, i) => a + i.quantity / i.pack_size, 0);
            const inCart = (found ? found.quantity : 0) + usedLoose;
            if (inCart + 1 > Number(p.stock)) {
                flash(`Only ${qty(p.stock)} of ${label(p)} in stock`, 'warn');
                if (Number(p.stock) <= inCart) return c;
            }
            if (found) return c.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
            return [...c, { key, mode: 'pack', product_id: p.id, name: label(p), sku: p.sku, unit_price: Number(p.price), tax_rate: Number(p.tax_rate), stock: Number(p.stock), quantity: 1, disc: catDisc(p), dtype: 'pct', batch: p.batch ?? null }];
        });
    };

    const addLoose = (p, amount) => {
        const n = Number(amount);
        if (!n || n <= 0) return;
        const packSize = Number(p.pack_size) || 1;
        const key = `${p.id}:loose`;
        setCart((c) => {
            const found = c.find((i) => i.key === key);
            const packs = c.filter((i) => i.product_id === p.id && i.mode === 'pack').reduce((a, i) => a + i.quantity, 0);
            const total = (found ? found.quantity : 0) + n;
            if (packs + total / packSize > Number(p.stock) + 1e-6) {
                flash(`Only ${qty(Number(p.stock) * packSize)} ${p.loose_unit} of ${label(p)} in stock`, 'warn');
                return c;
            }
            if (found) return c.map((i) => (i.key === key ? { ...i, quantity: total } : i));
            return [...c, { key, mode: 'loose', product_id: p.id, name: label(p), sku: p.sku, unit_price: Number(p.loose_price), tax_rate: Number(p.tax_rate), stock: Number(p.stock) * packSize, pack_size: packSize, loose_unit: p.loose_unit, quantity: n, disc: catDisc(p), dtype: 'pct', batch: p.batch ?? null }];
        });
        setLooseFor(null);
        setLooseQty('');
    };

    const setQty = (key, q) => setCart((c) => c.map((i) => (i.key === key ? { ...i, quantity: Math.max(0, Math.min(Number(q) || 0, i.stock)) } : i)).filter((i) => i.quantity > 0 || q === ''));
    const remove = (key) => setCart((c) => c.filter((i) => i.key !== key));

    const sizesFor = (p) => (pharmacy?.loose_sizes || [])
        .map((s) => ({ label: s.label, n: Number(s.qty), unit: s.unit }))
        .filter((s) => s.n > 0 && (!p.loose_unit || s.unit === p.loose_unit));

    const saveMarket = async () => {
        setMarketBusy(true);
        setMarketErr(null);
        try {
            const isNew = !!market.product.isNew;
            const { data } = await axios.post(route('ph.market.store'), {
                product_id: isNew ? null : market.product.id,
                new_name: isNew ? market.product.name : null, new_price: isNew ? market.new_price : null, new_category_id: isNew ? market.new_category_id || null : null,
                supplier_id: market.supplier_id || null, supplier_name: market.supplier_name || null,
                quantity: market.quantity, unit_cost: market.unit_cost, batch_no: market.batch_no || null, exp_date: market.exp_date || null,
                paid: market.paid, payment_method: 'cash',
            });
            if (isNew) {
                setProducts((list) => [data.product, ...list]);
                flash(`${data.product.name} added to products, ${data.purchase} booked`);
                add({ ...data.product, stock: Number(data.product.stock) });
            } else {
                setProducts((list) => list.map((x) => (x.id === data.product.id ? { ...x, stock: data.product.stock } : x)));
                flash(`${data.purchase} booked to supplier, stock added`);
                add({ ...market.product, stock: data.product.stock });
            }
            setMarket(null);
        } catch (e) {
            const errs = e.response?.data?.errors;
            setMarketErr(errs ? Object.values(errs).flat().join(' ') : e.response?.data?.message || 'Could not save.');
        } finally {
            setMarketBusy(false);
        }
    };

    const lineGross = (i) => round2(i.quantity * i.unit_price);
    const lineDisc = (i) => (i.dtype === 'amt' ? Math.min(lineGross(i), round2(Number(i.disc) || 0)) : round2((lineGross(i) * Math.min(Number(i.disc) || 0, 100)) / 100));
    const linePct = (i) => (lineGross(i) > 0 ? round2((lineDisc(i) / lineGross(i)) * 100) : 0);
    const setDtype = (key, t) => setCart((c) => c.map((i) => (i.key === key && i.dtype !== t ? { ...i, dtype: t, disc: '' } : i)));
    const lineNet = (i) => round2(lineGross(i) - lineDisc(i));
    const setDisc = (key, v) => setCart((c) => c.map((i) => (i.key === key ? { ...i, disc: v.replace(/[^0-9.]/g, '').slice(0, 8) } : i)));
    const catName = (id) => categories.find((c) => c.id === id)?.name;
    const shortDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) : '');

    const totals = useMemo(() => {
        let subtotal = 0;
        let tax = 0;
        let itemDisc = 0;
        cart.forEach((i) => {
            const line = lineNet(i);
            itemDisc += lineDisc(i);
            subtotal += line;
            tax += round2((line * i.tax_rate) / 100);
        });
        const raw = discType === 'percent' ? (subtotal * Math.min(Number(discount) || 0, 100)) / 100 : Number(discount) || 0;
        const disc = Math.min(round2(raw), subtotal + tax);
        return { subtotal: round2(subtotal), tax: round2(tax), discount: round2(disc), total: round2(subtotal + tax - disc), itemDisc: round2(itemDisc), items: cart.reduce((a, i) => a + (i.mode === 'loose' ? 1 : i.quantity), 0) };
    }, [cart, discount, discType]);

    const lookupCode = async (code) => {
        const { data } = await axios.get(route('pos.lookup'), { params: { q: code, exact: 1 } });
        if (data.product) {
            add(data.product);
            flash(`Added ${data.product.name}`);
            return true;
        }
        return false;
    };

    const onSearchEnter = async (e) => {
        if (e.key !== 'Enter') return;
        const code = term.trim();
        if (!code) return;
        if (await lookupCode(code)) {
            setTerm('');
        } else if (products.length === 1) {
            add(products[0]);
            setTerm('');
        } else {
            flash('No product with that barcode', 'warn');
        }
    };

    const dp = Number(tenant.settings?.currency_decimals ?? 2);
    const openPay = () => {
        setError(null);
        setMethod('cash');
        setTendered(String(totals.total.toFixed(dp)));
        setPayOpen(true);
    };

    const change = Math.max(0, round2((Number(tendered) || 0) - totals.total));
    const quickCash = useMemo(() => {
        const t = totals.total;
        const opts = new Set(dp === 0
            ? [Math.ceil(t), Math.ceil(t / 50) * 50, Math.ceil(t / 100) * 100, Math.ceil(t / 500) * 500, Math.ceil(t / 1000) * 1000, 5000]
            : [t, Math.ceil(t), Math.ceil(t / 5) * 5, Math.ceil(t / 10) * 10, Math.ceil(t / 20) * 20, Math.ceil(t / 50) * 50, 100]);
        return [...opts].filter((v) => v >= t).sort((a, b) => a - b).slice(0, 5);
    }, [totals.total]);

    const complete = async () => {
        setSubmitting(true);
        setError(null);
        try {
            const { data } = await axios.post(route('pos.store'), {
                customer_id: customerId || null,
                items: cart.filter((i) => i.quantity > 0).map((i) => (i.mode === 'loose'
                    ? { product_id: i.product_id, mode: 'loose', loose_qty: i.quantity, quantity: Math.max(0.0001, i.quantity / i.pack_size), unit_price: i.unit_price, ...lineDiscPayload(i) }
                    : { product_id: i.product_id, quantity: i.quantity, unit_price: i.unit_price, ...lineDiscPayload(i) })),
                discount: totals.discount,
                payment_method: method,
                paid_amount: Number(tendered) || 0,
            });
            setReceipt({ ...data.sale, whatsapp_auto: data.whatsapp_auto });
            setPayOpen(false);
            setCart([]);
            resetDiscount();
            setCustomerId('');
            const fresh = await axios.get(route('pos.lookup'), { params: { q: term, category } });
            setProducts(fresh.data.products);
        } catch (e) {
            const errs = e.response?.data?.errors;
            setError(errs ? Object.values(errs).flat().join(' ') : e.response?.data?.message || 'Could not complete the sale.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex h-screen flex-col bg-slate-100">
            <Head title="POS" />
            <Flash />
            <header className="flex h-14 shrink-0 items-center gap-3 bg-slate-900 px-4 text-white">
                <Link href={route('dashboard')} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white">
                    <ArrowLeft className="h-4 w-4" /> Back
                </Link>
                <div className="h-6 w-px bg-white/15" />
                <div className="text-sm">
                    <span className="font-semibold">{tenant.name}</span>
                    <span className="text-slate-400"> · {tenant.branch?.name}</span>
                </div>
                <div className="ml-auto hidden items-center gap-4 text-xs text-slate-400 md:flex">
                    <span><kbd className="rounded bg-white/10 px-1.5 py-0.5">F2</kbd> Search</span>
                    <span><kbd className="rounded bg-white/10 px-1.5 py-0.5">F9</kbd> Pay</span>
                    <span className="text-slate-300">Cashier: {auth.user.name}</span>
                </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                {/* Products */}
                <section className="flex min-h-0 flex-1 flex-col p-4">
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-3 left-3.5 h-5 w-5 text-slate-400" />
                            <input
                                ref={searchRef}
                                autoFocus
                                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-11 text-base shadow-xs focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
                                placeholder="Scan barcode or search products..."
                                value={term}
                                onChange={(e) => setTerm(e.target.value)}
                                onKeyDown={onSearchEnter}
                            />
                            {loading && <Loader2 className="absolute top-3 right-3.5 h-5 w-5 animate-spin text-slate-400" />}
                        </div>
                        <ScanButton onClick={() => setScan(true)} className="!py-2.5" />
                        {pharmacy?.can_purchase && (
                            <Button variant="secondary" icon={Store} className="!py-2.5" onClick={() => { setMarketErr(null); setMarket({ product: null, search: '', supplier_id: pharmacy.local_suppliers.find((x) => x.is_local)?.id ?? '', supplier_name: '', quantity: 1, unit_cost: '', cost_mode: 'rs', cost_pct: '', batch_no: '', exp_date: '', paid: false }); }}>
                                Market purchase
                            </Button>
                        )}
                    </div>

                    {categories.length > 12 ? (
                        <div className="mt-3 flex items-center gap-2">
                            <select className="input max-w-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
                                <option value="">All categories ({categories.length})</option>
                                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            {category && <button className="text-sm text-brand-600" onClick={() => setCategory('')}>Clear</button>}
                        </div>
                    ) : (
                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                        {[{ id: '', name: 'All' }, ...categories].map((c) => (
                            <button
                                key={c.id}
                                onClick={() => setCategory(String(c.id))}
                                className={cx(
                                    'rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition',
                                    String(category) === String(c.id) ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50',
                                )}
                            >
                                {c.name}
                            </button>
                        ))}
                    </div>
                    )}

                    <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white pb-1 shadow-xs">
                        <div className="sticky top-0 z-10 grid grid-cols-12 gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                            <div className="col-span-6">Item & details</div>
                            <div className="col-span-2 text-right">Price</div>
                            <div className="col-span-2 text-right">Stock</div>
                            <div className="col-span-2" />
                        </div>
                        {products.map((p) => {
                            const out = Number(p.stock) <= 0;
                            return (
                                <div key={p.id} onClick={() => !out && add(p)} className={cx('grid cursor-pointer grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0', out ? 'cursor-not-allowed opacity-50' : 'hover:bg-brand-50/60')}>
                                    <div className="col-span-6 min-w-0">
                                        <div className="text-sm leading-snug font-semibold break-words text-slate-800">{p.name}{p.potency && <span className="ml-1 rounded bg-violet-50 px-1 text-xs font-semibold text-violet-700">{p.potency}</span>}</div>
                                        <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                                            {catName(p.category_id) && <span>{catName(p.category_id)}</span>}
                                            <span className="font-mono">{p.barcode || p.sku}</span>
                                            {p.batch && <span className="text-emerald-700">Batch {p.batch.no}{p.batch.exp ? ` · Exp ${shortDate(p.batch.exp)}` : ''}{p.batch.count > 1 ? ` (+${p.batch.count - 1} more)` : ''}</span>}
                                        </div>
                                    </div>
                                    <div className="col-span-2 text-right text-sm font-bold text-brand-700">{fmt(p.price)}</div>
                                    <div className={cx('col-span-2 text-right text-sm', out ? 'text-rose-600' : Number(p.stock) < 5 ? 'text-amber-600' : 'text-slate-600')}>{out ? 'Out' : qty(p.stock)}</div>
                                    <div className="col-span-2 flex justify-end">
                                        {pharmacy && p.allow_loose && !out && (
                                            <button onClick={(e) => { e.stopPropagation(); setLooseFor(p); setLooseQty(''); }} className="flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-700">
                                                <Droplets className="h-3 w-3" /> Loose
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {!products.length && <div className="py-16 text-center text-slate-500">No products match.</div>}
                    </div>
                </section>

                {/* Cart */}
                <aside className="flex max-h-[55vh] w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:max-h-none lg:w-[420px] lg:border-t-0 lg:border-l">
                    <div className="border-b border-slate-100 p-4">
                        <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-slate-400" />
                            <select className="input" value={customerId} onChange={(e) => pickCustomer(e.target.value)}>
                                <option value="">Walk-in customer</option>
                                {customers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.code ? `${c.code} · ` : ''}{c.name} {c.phone ? `(${c.phone})` : ''}{Number(c.discount_percent) > 0 ? ` · ${Number(c.discount_percent)}% off` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {cart.length === 0 ? (
                            <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-400">
                                <ShoppingCart className="mb-3 h-10 w-10" />
                                <p className="font-medium text-slate-500">Cart is empty</p>
                                <p className="mt-1 text-sm">Scan a barcode or tap a product to add it.</p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-100">
                                {cart.map((i) => (
                                    <li key={i.key} className="flex items-start gap-3 px-4 py-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="text-sm leading-snug font-semibold break-words text-slate-800">{i.name}</div>
                                            <div className="text-xs text-slate-500">
                                                {i.mode === 'loose' && <span className="mr-1 rounded bg-sky-50 px-1 font-semibold text-sky-700">Loose {qty(i.quantity)} {i.loose_unit}</span>}
                                                <span className="mr-1">Rate {sym}</span>
                                                <input className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-right text-xs font-semibold text-slate-700" value={i.unit_price} onChange={(e) => setRate(i.key, e.target.value)} onBlur={() => fixRate(i.key)} title="Change the rate for this bill" />
                                                {i.mode === 'loose' ? `/${i.loose_unit}` : ''} {i.tax_rate > 0 && <span className="text-slate-400">+ tax</span>}
                                                {i.orig_price !== undefined && Number(i.orig_price) !== Number(i.unit_price) && (
                                                    <span className="ml-1">
                                                        <span className="text-slate-400 line-through">{fmt(i.orig_price)}</span>
                                                        {can('products.edit') && <button type="button" className="ml-1 font-semibold text-brand-600 hover:underline" onClick={() => saveRate(i)}>Save as new rate</button>}
                                                    </span>
                                                )}
                                            </div>
                                            {i.batch && <div className="text-[11px] text-emerald-700">Batch {i.batch.no}{i.batch.exp ? ` · Exp ${shortDate(i.batch.exp)}` : ''}</div>}
                                            <div className="mt-1 flex items-center gap-1 text-xs">
                                                <span className="text-slate-500">Disc</span>
                                                <div className="flex rounded bg-slate-100 p-0.5 font-bold">
                                                    {[['pct', '%'], ['amt', sym]].map(([k, l]) => (
                                                        <button key={k} type="button" onClick={() => setDtype(i.key, k)} className={cx('rounded px-1.5', (i.dtype || 'pct') === k ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500')}>{l}</button>
                                                    ))}
                                                </div>
                                                <input className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-right text-xs" placeholder="0" value={i.disc} onChange={(e) => setDisc(i.key, e.target.value)} />
                                                {lineDisc(i) > 0 && <span className="font-semibold text-emerald-700">-{fmt(lineDisc(i))}{i.dtype === 'amt' ? ` (${linePct(i)}%)` : ''}</span>}
                                            </div>
                                        </div>
                                        <div className="flex items-center rounded-lg border border-slate-200">
                                            <button className="p-1.5 text-slate-500 hover:text-slate-800" onClick={() => setQty(i.key, i.quantity - (i.mode === 'loose' ? 5 : 1))}>
                                                <Minus className="h-3.5 w-3.5" />
                                            </button>
                                            <input
                                                className="w-10 border-0 p-0 text-center text-sm font-semibold focus:ring-0 focus:outline-none"
                                                value={i.quantity}
                                                onChange={(e) => setQty(i.key, e.target.value)}
                                            />
                                            <button className="p-1.5 text-slate-500 hover:text-slate-800" onClick={() => setQty(i.key, i.quantity + (i.mode === 'loose' ? 5 : 1))}>
                                                <Plus className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                        <div className="w-20 text-right text-sm font-semibold text-slate-800">
                                            {lineDisc(i) > 0 && <div className="text-[11px] font-normal text-slate-400 line-through">{fmt(lineGross(i))}</div>}
                                            {fmt(lineNet(i))}
                                        </div>
                                        <button className="text-slate-300 hover:text-rose-500" onClick={() => remove(i.key)}>
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="border-t border-slate-200 bg-slate-50 p-4">
                        <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between text-slate-600"><span>Items</span><span>{qty(totals.items)}</span></div>
                            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{fmt(totals.subtotal)}</span></div>
                            {totals.itemDisc > 0 && <div className="flex justify-between text-xs text-emerald-700"><span>Item discounts (included)</span><span>-{fmt(totals.itemDisc)}</span></div>}
                            <div className="flex justify-between text-slate-600"><span>Sales tax</span><span>{fmt(totals.tax)}</span></div>
                            <div className="flex items-center justify-between gap-2 text-slate-600">
                                <span className="flex items-center gap-1"><Percent className="h-3.5 w-3.5" /> Discount{autoFilled && <span className="rounded bg-emerald-50 px-1 text-xs font-semibold text-emerald-700">customer</span>}</span>
                                <div className="flex items-center gap-1.5">
                                    <div className="flex rounded-md bg-slate-100 p-0.5 text-xs font-bold">
                                        {[['amount', sym], ['percent', '%']].map(([k, l]) => (
                                            <button key={k} type="button" onClick={() => { if (discType !== k) { setDiscType(k); setDiscount(''); setAutoFilled(false); } }}
                                                className={cx('min-w-8 rounded px-2 py-1', discType === k ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500 hover:text-slate-700')}>{l}</button>
                                        ))}
                                    </div>
                                    <div className="relative">
                                        <input
                                            className="w-24 rounded-md border border-slate-300 py-1 pr-6 pl-2 text-right text-sm"
                                            value={discount}
                                            placeholder="0"
                                            onChange={(e) => { setAutoFilled(false); setDiscount(e.target.value.replace(/[^0-9.]/g, '')); }}
                                        />
                                        <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-slate-400">{discType === 'percent' ? '%' : sym}</span>
                                    </div>
                                </div>
                            </div>
                            {discType === 'percent' && totals.discount > 0 && (
                                <div className="-mt-1 text-right text-xs text-emerald-700">{Number(discount)}% off = {fmt(totals.discount)}</div>
                            )}
                            <div className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold text-slate-900">
                                <span>Total</span>
                                <span>{fmt(totals.total)}</span>
                            </div>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                            <Button variant="secondary" onClick={() => { setCart([]); resetDiscount(); }} disabled={!cart.length}>
                                Clear
                            </Button>
                            <Button variant="success" size="lg" className="col-span-2" onClick={openPay} disabled={!cart.length}>
                                Pay {fmt(totals.total)}
                            </Button>
                        </div>
                    </div>
                </aside>
            </div>

            {notice && (
                <div className={cx('fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-medium text-white shadow-lg', notice.type === 'warn' ? 'bg-amber-600' : 'bg-slate-900')}>
                    {notice.text}
                </div>
            )}

            <ScannerModal
                open={scan}
                onClose={() => setScan(false)}
                onDetected={async (code) => {
                    if (!(await lookupCode(code))) flash(`No product for ${code}`, 'warn');
                }}
            />

            <Modal open={payOpen} onClose={() => !submitting && setPayOpen(false)} title={`Collect payment: ${fmt(totals.total)}`} size="md">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {METHODS.map((m) => (
                        <button
                            key={m.value}
                            onClick={() => {
                                setMethod(m.value);
                                if (m.value !== 'cash') setTendered(String(totals.total.toFixed(dp)));
                            }}
                            className={cx(
                                'flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-xs font-semibold',
                                method === m.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:border-slate-300',
                            )}
                        >
                            <m.icon className="h-5 w-5" /> {m.label}
                        </button>
                    ))}
                </div>
                <div className="mt-5">
                    <label className="label">Amount received</label>
                    <input className="input text-2xl font-bold" value={tendered} onChange={(e) => setTendered(e.target.value.replace(/[^0-9.]/g, ''))} autoFocus />
                    {method === 'cash' && (
                        <div className="mt-2 flex flex-wrap gap-2">
                            {quickCash.map((v) => (
                                <button key={v} onClick={() => setTendered(v.toFixed(dp))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200">
                                    {fmt(v)}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-xs font-semibold text-slate-500 uppercase">Total due</div>
                        <div className="text-xl font-bold text-slate-900">{fmt(totals.total)}</div>
                    </div>
                    <div className={cx('rounded-xl p-3', Number(tendered) < totals.total ? 'bg-amber-50' : 'bg-emerald-50')}>
                        <div className="text-xs font-semibold text-slate-500 uppercase">{Number(tendered) < totals.total ? 'Balance (on account)' : 'Change'}</div>
                        <div className={cx('text-xl font-bold', Number(tendered) < totals.total ? 'text-amber-700' : 'text-emerald-700')}>
                            {fmt(Number(tendered) < totals.total ? totals.total - (Number(tendered) || 0) : change)}
                        </div>
                    </div>
                </div>
                {Number(tendered) < totals.total && !customerId && (
                    <p className="mt-3 text-sm text-amber-700">Partial payment: select a customer so the balance can be tracked.</p>
                )}
                {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setPayOpen(false)} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button variant="success" size="lg" onClick={complete} loading={submitting} disabled={Number(tendered) < totals.total && !customerId}>
                        Complete sale
                    </Button>
                </div>
            </Modal>

            <Modal open={!!looseFor} onClose={() => setLooseFor(null)} title={looseFor ? `Loose: ${label(looseFor)}` : ''} size="sm">
                {looseFor && (
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">{fmt(looseFor.loose_price)} per {looseFor.loose_unit} · bottle/pack = {qty(looseFor.pack_size)} {looseFor.loose_unit} · in stock {qty(Number(looseFor.stock) * Number(looseFor.pack_size || 1))} {looseFor.loose_unit}</p>
                        <div className="flex flex-wrap gap-2">
                            {sizesFor(looseFor).map((s) => (
                                <button key={s.label} onClick={() => addLoose(looseFor, s.n)} className="rounded-xl border-2 border-sky-200 bg-sky-50 px-4 py-2 text-sm font-bold text-sky-800 hover:border-sky-500">
                                    {s.label}<div className="text-xs font-medium text-sky-600">{fmt(s.n * looseFor.loose_price)}</div>
                                </button>
                            ))}
                        </div>
                        <div className="flex items-end gap-2">
                            <div className="flex-1"><label className="label">Custom quantity ({looseFor.loose_unit})</label><input className="input" autoFocus value={looseQty} onChange={(e) => setLooseQty(e.target.value.replace(/[^0-9.]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && addLoose(looseFor, looseQty)} /></div>
                            <Button onClick={() => addLoose(looseFor, looseQty)} disabled={!Number(looseQty)}>Add {Number(looseQty) ? fmt(Number(looseQty) * looseFor.loose_price) : ''}</Button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal open={!!market} onClose={() => !marketBusy && setMarket(null)} title="Market purchase" size="md">
                {market && (
                    <div className="space-y-4">
                        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Medicine not in stock? Buy it from the market, book it here to a local supplier, and it goes straight into stock and the cart.</p>
                        {!market.product ? (
                            <div>
                                <label className="label">Medicine</label>
                                <input className="input" autoFocus placeholder="Type to search" value={market.search} onChange={async (e) => {
                                    const v = e.target.value;
                                    setMarket((m) => ({ ...m, search: v }));
                                    const { data } = await axios.get(route('pos.lookup'), { params: { q: v } });
                                    setMarket((m) => (m && m.search === v ? { ...m, results: data.products } : m));
                                }} />
                                {market.search.trim().length > 1 && (
                                    <button type="button" className="mt-2 w-full rounded-lg border border-dashed border-brand-300 bg-brand-50 px-3 py-2 text-left text-sm font-semibold text-brand-700 hover:bg-brand-100"
                                        onClick={() => setMarket((m) => ({ ...m, product: { isNew: true, name: m.search.trim(), price: 0, cost_price: 0 }, new_price: '', new_category_id: '', unit_cost: '' }))}>
                                        + Not in the list? Add "{market.search.trim()}" as a new medicine
                                    </button>
                                )}
                                <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                                    {(market.results ?? products).slice(0, 30).map((p) => (
                                        <li key={p.id}><button className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => setMarket((m) => ({ ...m, product: p, unit_cost: Number(p.cost_price) || '' }))}><span>{label(p)}</span><span className="text-xs text-slate-500">{qty(p.stock)} in stock</span></button></li>
                                    ))}
                                </ul>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><b>{label(market.product)}{market.product.isNew && <span className="ml-2 rounded bg-brand-100 px-1.5 text-xs text-brand-700">new medicine</span>}</b><button className="text-xs text-brand-600" onClick={() => setMarket((m) => ({ ...m, product: null }))}>Change</button></div>
                                {market.product.isNew && (
                                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-brand-100 bg-brand-50/40 p-3">
                                        <div><label className="label">Medicine name</label><input className="input" value={market.product.name} onChange={(e) => setMarket((m) => ({ ...m, product: { ...m.product, name: e.target.value } }))} /></div>
                                        <div><label className="label">Selling price (per pack)</label><input className="input" value={market.new_price} onChange={(e) => setMarket((m) => ({ ...m, new_price: e.target.value.replace(/[^0-9.]/g, ''), product: { ...m.product, price: Number(e.target.value.replace(/[^0-9.]/g, '')) || 0 } }))} placeholder="e.g. 350" /></div>
                                        <div className="col-span-2"><label className="label">Category (optional)</label>
                                            <select className="input" value={market.new_category_id} onChange={(e) => setMarket((m) => ({ ...m, new_category_id: e.target.value }))}>
                                                <option value="">None</option>
                                                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-3">
                                    <div><label className="label">Local supplier</label>
                                        <select className="input" value={market.supplier_id} onChange={(e) => setMarket((m) => ({ ...m, supplier_id: e.target.value }))}>
                                            <option value="">New supplier...</option>
                                            {pharmacy.local_suppliers.map((x) => <option key={x.id} value={x.id}>{x.company || x.name}{x.is_local ? ' (local)' : ''}</option>)}
                                        </select>
                                    </div>
                                    {!market.supplier_id && <div><label className="label">New supplier name</label><input className="input" value={market.supplier_name} onChange={(e) => setMarket((m) => ({ ...m, supplier_name: e.target.value }))} placeholder="e.g. Saddar market store" /></div>}
                                    <div><label className="label">Quantity (packs)</label><input className="input" value={market.quantity} onChange={(e) => setMarket((m) => ({ ...m, quantity: e.target.value }))} /></div>
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <label className="label">{market.cost_mode === 'pct' ? 'Bought at % off sale price' : 'Cost per pack'}</label>
                                            <div className="mb-1 flex rounded bg-slate-100 p-0.5 text-xs font-bold">
                                                {[['rs', sym], ['pct', '%']].map(([k, l]) => (
                                                    <button key={k} type="button" onClick={() => setMarket((m) => ({ ...m, cost_mode: k }))} className={cx('rounded px-2 py-0.5', market.cost_mode === k ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500')}>{l}</button>
                                                ))}
                                            </div>
                                        </div>
                                        {market.cost_mode === 'pct' ? (
                                            <>
                                                <input className="input" placeholder="e.g. 35" value={market.cost_pct} onChange={(e) => {
                                                    const pct = e.target.value.replace(/[^0-9.]/g, '');
                                                    setMarket((m) => ({ ...m, cost_pct: pct, unit_cost: pct === '' ? '' : String(Math.round(Number(m.product.price) * (1 - Math.min(Number(pct), 100) / 100) * 100) / 100) }));
                                                }} />
                                                <p className="mt-1 text-xs text-slate-500">Sale price {fmt(market.product.price)} − {Number(market.cost_pct || 0)}% = cost <b>{fmt(market.unit_cost || 0)}</b> per pack</p>
                                            </>
                                        ) : (
                                            <input className="input" value={market.unit_cost} onChange={(e) => setMarket((m) => ({ ...m, unit_cost: e.target.value }))} />
                                        )}
                                    </div>
                                    <div><label className="label">Batch no.</label><input className="input" value={market.batch_no} onChange={(e) => setMarket((m) => ({ ...m, batch_no: e.target.value }))} /></div>
                                    <div><label className="label">Expiry</label><input type="date" className="input" value={market.exp_date} onChange={(e) => setMarket((m) => ({ ...m, exp_date: e.target.value }))} /></div>
                                </div>
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={market.paid} onChange={(e) => setMarket((m) => ({ ...m, paid: e.target.checked }))} /> Paid in cash now (leave unticked to add it to the supplier balance)</label>
                            </>
                        )}
                        {marketErr && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{marketErr}</p>}
                        <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={() => setMarket(null)} disabled={marketBusy}>Cancel</Button>
                            <Button onClick={saveMarket} loading={marketBusy} disabled={!market.product || !Number(market.quantity) || (market.product.isNew && (!market.product.name?.trim() || market.new_price === ''))}>Book & add to cart</Button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Sale completed" size="md">
                {receipt && (
                    <>
                        <div className="mb-4 flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-emerald-800">
                            <CheckCircle2 className="h-6 w-6" />
                            <div>
                                <div className="font-semibold">{receipt.invoice_no} saved</div>
                                {Number(receipt.change_amount) > 0 && <div className="text-sm">Give change: <strong>{fmt(receipt.change_amount)}</strong></div>}
                            </div>
                        </div>
                        <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 py-3">
                            <Receipt sale={receipt} tenant={tenant} />
                        </div>
                        <div className="mt-4 flex justify-end gap-2">
                            {tenant.whatsapp_connected ? (
                                receipt.whatsapp_auto ? (
                                    <span className="flex items-center gap-1 self-center text-sm font-semibold text-emerald-700"><MessageCircle className="h-4 w-4" /> Bill sent on WhatsApp</span>
                                ) : receipt.customer?.phone ? (
                                    <Button variant="success" icon={MessageCircle} onClick={() => router.post(route('whatsapp.sale', receipt.id), {}, { preserveState: true, preserveScroll: true, onSuccess: () => setReceipt((r) => ({ ...r, whatsapp_auto: true })) })}>Send bill on WhatsApp</Button>
                                ) : null
                            ) : pharmacy && (
                                <a href={waLink(receipt.customer?.phone, saleMessage(receipt, tenant), pharmacy.country)} target="_blank" rel="noreferrer">
                                    <Button variant="success" icon={MessageCircle}>WhatsApp bill</Button>
                                </a>
                            )}
                            <Button variant="secondary" onClick={printReceipt} icon={Printer}>
                                Print receipt
                            </Button>
                            <Button onClick={() => { setReceipt(null); searchRef.current?.focus(); }}>New sale</Button>
                        </div>
                    </>
                )}
            </Modal>
        </div>
    );
}

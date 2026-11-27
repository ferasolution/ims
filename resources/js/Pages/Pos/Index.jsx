import { Head, Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft, Search, Minus, Plus, Trash2, User, Banknote, CreditCard, Smartphone, Landmark, ShoppingCart, Printer, CheckCircle2, Package, Percent, Loader2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import Flash from '@/Components/Flash';
import Receipt, { printReceipt } from '@/Components/Receipt';
import { ScanButton, ScannerModal } from '@/Components/Scanner';
import { Button, Modal, cx } from '@/Components/ui';
import { qty, useCurrency } from '@/lib/format';

const METHODS = [
    { value: 'cash', label: 'Cash', icon: Banknote },
    { value: 'card', label: 'Card', icon: CreditCard },
    { value: 'mobile', label: 'Mobile / Wallet', icon: Smartphone },
    { value: 'bank', label: 'Bank transfer', icon: Landmark },
];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function Pos({ categories, customers, products: initial }) {
    const { tenant, auth } = usePage().props;
    const fmt = useCurrency();
    const [products, setProducts] = useState(initial);
    const [term, setTerm] = useState('');
    const [category, setCategory] = useState('');
    const [loading, setLoading] = useState(false);
    const [cart, setCart] = useState([]);
    const [customerId, setCustomerId] = useState('');
    const [discount, setDiscount] = useState('');
    const [payOpen, setPayOpen] = useState(false);
    const [method, setMethod] = useState('cash');
    const [tendered, setTendered] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [scan, setScan] = useState(false);
    const [notice, setNotice] = useState(null);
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

    const add = (p) => {
        setCart((c) => {
            const found = c.find((i) => i.product_id === p.id);
            const inCart = found ? found.quantity : 0;
            if (inCart + 1 > Number(p.stock)) {
                flash(`Only ${qty(p.stock)} of ${p.name} in stock`, 'warn');
                if (Number(p.stock) <= inCart) return c;
            }
            if (found) return c.map((i) => (i.product_id === p.id ? { ...i, quantity: i.quantity + 1 } : i));
            return [...c, { product_id: p.id, name: p.name, sku: p.sku, unit_price: Number(p.price), tax_rate: Number(p.tax_rate), stock: Number(p.stock), quantity: 1 }];
        });
    };

    const setQty = (id, q) => setCart((c) => c.map((i) => (i.product_id === id ? { ...i, quantity: Math.max(0, Math.min(Number(q) || 0, i.stock)) } : i)).filter((i) => i.quantity > 0 || q === ''));
    const remove = (id) => setCart((c) => c.filter((i) => i.product_id !== id));

    const totals = useMemo(() => {
        let subtotal = 0;
        let tax = 0;
        cart.forEach((i) => {
            const line = round2(i.quantity * i.unit_price);
            subtotal += line;
            tax += round2((line * i.tax_rate) / 100);
        });
        const disc = Math.min(Number(discount) || 0, subtotal + tax);
        return { subtotal: round2(subtotal), tax: round2(tax), discount: round2(disc), total: round2(subtotal + tax - disc), items: cart.reduce((a, i) => a + i.quantity, 0) };
    }, [cart, discount]);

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

    const openPay = () => {
        setError(null);
        setMethod('cash');
        setTendered(String(totals.total.toFixed(2)));
        setPayOpen(true);
    };

    const change = Math.max(0, round2((Number(tendered) || 0) - totals.total));
    const quickCash = useMemo(() => {
        const t = totals.total;
        const opts = new Set([t, Math.ceil(t), Math.ceil(t / 5) * 5, Math.ceil(t / 10) * 10, Math.ceil(t / 20) * 20, Math.ceil(t / 50) * 50, 100]);
        return [...opts].filter((v) => v >= t).sort((a, b) => a - b).slice(0, 5);
    }, [totals.total]);

    const complete = async () => {
        setSubmitting(true);
        setError(null);
        try {
            const { data } = await axios.post(route('pos.store'), {
                customer_id: customerId || null,
                items: cart.filter((i) => i.quantity > 0).map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_price: i.unit_price })),
                discount: totals.discount,
                payment_method: method,
                paid_amount: Number(tendered) || 0,
            });
            setReceipt(data.sale);
            setPayOpen(false);
            setCart([]);
            setDiscount('');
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
                    </div>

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

                    <div className="mt-3 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto pb-4 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                        {products.map((p) => {
                            const out = Number(p.stock) <= 0;
                            return (
                                <button
                                    key={p.id}
                                    onClick={() => !out && add(p)}
                                    disabled={out}
                                    className={cx(
                                        'group flex flex-col rounded-xl border bg-white p-3 text-left shadow-xs transition',
                                        out ? 'cursor-not-allowed border-slate-200 opacity-50' : 'border-slate-200 hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-md',
                                    )}
                                >
                                    <div className="mb-2 grid h-16 place-items-center rounded-lg bg-slate-50">
                                        {p.image ? <img src={`/uploads/${p.image}`} className="h-14 object-contain" alt="" /> : <Package className="h-7 w-7 text-slate-300 group-hover:text-brand-400" />}
                                    </div>
                                    <div className="line-clamp-2 min-h-[2.5rem] text-sm font-medium text-slate-800">{p.name}</div>
                                    <div className="mt-1 flex items-center justify-between">
                                        <span className="font-bold text-brand-700">{fmt(p.price)}</span>
                                        <span className={cx('text-xs', out ? 'text-rose-600' : Number(p.stock) < 10 ? 'text-amber-600' : 'text-slate-400')}>
                                            {out ? 'Out' : `${qty(p.stock)} left`}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                        {!products.length && <div className="col-span-full py-16 text-center text-slate-500">No products match.</div>}
                    </div>
                </section>

                {/* Cart */}
                <aside className="flex max-h-[55vh] w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:max-h-none lg:w-[420px] lg:border-t-0 lg:border-l">
                    <div className="border-b border-slate-100 p-4">
                        <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-slate-400" />
                            <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                                <option value="">Walk-in customer</option>
                                {customers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} {c.phone ? `(${c.phone})` : ''}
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
                                    <li key={i.product_id} className="flex items-center gap-3 px-4 py-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-medium text-slate-800">{i.name}</div>
                                            <div className="text-xs text-slate-500">
                                                {fmt(i.unit_price)} {i.tax_rate > 0 && <span className="text-slate-400">+ tax</span>}
                                            </div>
                                        </div>
                                        <div className="flex items-center rounded-lg border border-slate-200">
                                            <button className="p-1.5 text-slate-500 hover:text-slate-800" onClick={() => setQty(i.product_id, i.quantity - 1)}>
                                                <Minus className="h-3.5 w-3.5" />
                                            </button>
                                            <input
                                                className="w-10 border-0 p-0 text-center text-sm font-semibold focus:ring-0 focus:outline-none"
                                                value={i.quantity}
                                                onChange={(e) => setQty(i.product_id, e.target.value)}
                                            />
                                            <button className="p-1.5 text-slate-500 hover:text-slate-800" onClick={() => setQty(i.product_id, i.quantity + 1)}>
                                                <Plus className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                        <div className="w-20 text-right text-sm font-semibold text-slate-800">{fmt(i.quantity * i.unit_price)}</div>
                                        <button className="text-slate-300 hover:text-rose-500" onClick={() => remove(i.product_id)}>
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
                            <div className="flex justify-between text-slate-600"><span>Sales tax</span><span>{fmt(totals.tax)}</span></div>
                            <div className="flex items-center justify-between text-slate-600">
                                <span className="flex items-center gap-1"><Percent className="h-3.5 w-3.5" /> Discount ($)</span>
                                <input
                                    className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right text-sm"
                                    value={discount}
                                    placeholder="0.00"
                                    onChange={(e) => setDiscount(e.target.value.replace(/[^0-9.]/g, ''))}
                                />
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold text-slate-900">
                                <span>Total</span>
                                <span>{fmt(totals.total)}</span>
                            </div>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                            <Button variant="secondary" onClick={() => { setCart([]); setDiscount(''); }} disabled={!cart.length}>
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
                                if (m.value !== 'cash') setTendered(String(totals.total.toFixed(2)));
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
                                <button key={v} onClick={() => setTendered(v.toFixed(2))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200">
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

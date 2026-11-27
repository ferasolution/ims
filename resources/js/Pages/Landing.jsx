import { Head, Link, usePage } from '@inertiajs/react';
import {
    ScanBarcode, Store, ArrowLeftRight, ShieldCheck, BarChart3, Receipt, ShoppingCart, Printer, Check, Smartphone, Cloud, Gem, Scale,
    TrendingUp, Recycle, ArrowRight, Sparkles, Zap, Lock, Globe2, ChevronDown, Package, Users, Star, PlayCircle, Menu, X, Wallet, Boxes,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Logo from '@/Components/Logo';
import { money } from '@/lib/format';

const cx = (...c) => c.filter(Boolean).join(' ');

function useReveal() {
    useEffect(() => {
        const els = document.querySelectorAll('.reveal');
        const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.12 });
        els.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, []);
}

function Counter({ to, suffix = '', prefix = '', duration = 1600 }) {
    const [n, setN] = useState(0);
    const ref = useRef(null);
    useEffect(() => {
        const io = new IntersectionObserver(([e]) => {
            if (!e.isIntersecting) return;
            io.disconnect();
            const start = performance.now();
            const tick = (t) => {
                const p = Math.min(1, (t - start) / duration);
                setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
                if (p < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        });
        if (ref.current) io.observe(ref.current);
        const fallback = setTimeout(() => setN((v) => (v === 0 ? to : v)), 4000);
        return () => {
            io.disconnect();
            clearTimeout(fallback);
        };
    }, [to]);
    return <span ref={ref}>{prefix}{n.toLocaleString('en-US')}{suffix}</span>;
}

const NAV = [['Features', '#features'], ['Industries', '#industries'], ['Pricing', '#pricing'], ['FAQ', '#faq']];

const BENTO = [
    { icon: ScanBarcode, title: 'Lightning-fast POS', text: 'Scan with a USB scanner or any phone camera. Split payments, change, receipts and invoices in seconds.', span: 'md:col-span-2', tone: 'from-indigo-500/20 to-violet-500/10' },
    { icon: Store, title: 'Every branch, one view', text: 'Live stock per location, transfers with full history and branch-level access for your team.', tone: 'from-emerald-500/20 to-teal-500/10' },
    { icon: ShieldCheck, title: 'Roles that make sense', text: 'Owner, Manager, Cashier and Stock roles, or build your own with module-level permissions.', tone: 'from-sky-500/20 to-cyan-500/10' },
    { icon: BarChart3, title: 'Reports you will actually read', text: 'Sales, profit and loss, best sellers, stock valuation, staff performance. Export to CSV in one click.', span: 'md:col-span-2', tone: 'from-amber-500/20 to-orange-500/10' },
    { icon: Printer, title: 'Barcode & QR tags', text: 'EAN-13, UPC, Code 128 and QR labels for shelves and jewellery tags.', tone: 'from-pink-500/20 to-rose-500/10' },
    { icon: Lock, title: 'Audit trail built in', text: 'Every price change, rate update and stock adjustment is logged with who, when and why.', tone: 'from-slate-500/20 to-slate-400/10' },
    { icon: Cloud, title: 'Cloud, nothing to install', text: 'Works in the browser on desktop, tablet and mobile. Your data is backed up and isolated per business, and every update arrives automatically.', span: 'md:col-span-4', tone: 'from-violet-500/20 to-fuchsia-500/10' },
];

const FAQS = [
    ['Do I need special hardware?', 'No. Any computer, tablet or phone with a browser works. USB barcode scanners and thermal receipt printers plug in and work without setup, and the phone camera can scan barcodes and QR codes too.'],
    ['Can I run more than one branch?', 'Yes. Each plan includes a number of branches. Stock is tracked per branch, you can transfer between them, and staff can be limited to their own branch.'],
    ['How does the gold jewellery mode work?', 'Every piece is stored individually with gross weight, stones, net metal, karat, purity and solder. Prices are calculated from the daily gold rate with making and wastage, and old gold can be taken in exchange on the same bill.'],
    ['Which weight units are supported?', 'Grams, milligrams, tola, masha, ratti and point, with conversion values you can adjust to match your local practice.'],
    ['Is my data safe?', 'Each business has its own isolated data, every sensitive action is recorded in an audit trail, and completed sales are never deleted, only reversed with returns or adjustments.'],
    ['Can Fera Solution set it up for me?', 'Yes. Our team can import your products, configure branches and roles, and train your staff. Message us on WhatsApp to get started.'],
];

function RetailMock() {
    return (
        <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3 grid grid-cols-3 gap-2">
                {[['Cola 12oz', '$1.29'], ['Chips 8oz', '$4.49'], ['Milk 1/2 gal', '$5.49'], ['Coffee', '$4.29'], ['Batteries', '$9.99'], ['Cable 6ft', '$14.99']].map(([n, p], i) => (
                    <div key={n} className={cx('rounded-xl border border-white/10 bg-white/5 p-2.5 transition', i === 1 && 'ring-2 ring-indigo-400')}>
                        <div className="mb-2 grid h-10 place-items-center rounded-lg bg-white/5"><Package className="h-4 w-4 text-indigo-300" /></div>
                        <div className="truncate text-[11px] text-slate-300">{n}</div>
                        <div className="text-xs font-bold text-white">{p}</div>
                    </div>
                ))}
            </div>
            <div className="col-span-2 rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="mb-2 text-[11px] font-semibold text-slate-400 uppercase">Current sale</div>
                {[['Chips 8oz', '$4.49'], ['Cola x2', '$2.58'], ['Milk', '$5.49']].map(([n, p]) => (
                    <div key={n} className="flex justify-between border-b border-white/5 py-1.5 text-xs text-slate-300"><span>{n}</span><span>{p}</span></div>
                ))}
                <div className="mt-2 flex justify-between text-sm font-bold text-white"><span>Total</span><span>$13.43</span></div>
                <div className="mt-3 rounded-lg bg-emerald-500 py-2 text-center text-xs font-bold text-white">Pay $13.43</div>
            </div>
        </div>
    );
}

function GoldMock() {
    return (
        <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3 space-y-2">
                <div className="flex flex-wrap gap-3 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
                    <span className="font-semibold text-amber-300">Rate / tola</span><span>24K Rs 452,000</span><span>22K Rs 414,333</span><span>21K Rs 395,500</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                    {[['Bridal Set', '22K', '72.4 g'], ['Kangan Pair', '21K', '34.1 g'], ['Jhumka', '22K', '8.6 g']].map(([n, k, w], i) => (
                        <div key={n} className={cx('rounded-xl border border-white/10 bg-white/5 p-2.5', i === 0 && 'ring-2 ring-amber-400')}>
                            <div className="mb-2 grid h-10 place-items-center rounded-lg bg-gradient-to-br from-amber-300/30 to-yellow-500/10"><Gem className="h-4 w-4 text-amber-300" /></div>
                            <div className="truncate text-[11px] text-slate-300">{n}</div>
                            <div className="text-[10px] text-amber-300">{k} · {w}</div>
                        </div>
                    ))}
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-[11px] text-slate-300">
                    <div className="flex justify-between"><span>Gold 60.21 g fine x Rs 38,752/g</span><span className="text-white">Rs 2,333,258</span></div>
                    <div className="flex justify-between"><span>Making 63.6 g x Rs 3,500</span><span className="text-white">Rs 222,600</span></div>
                    <div className="flex justify-between"><span>Stones</span><span className="text-white">Rs 55,000</span></div>
                </div>
            </div>
            <div className="col-span-2 rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="mb-2 text-[11px] font-semibold text-slate-400 uppercase">Bill</div>
                <div className="flex justify-between py-1 text-xs text-slate-300"><span>Bridal Set</span><span>Rs 2,610,858</span></div>
                <div className="flex justify-between py-1 text-xs text-amber-300"><span>Old gold 12.4 g</span><span>-Rs 401,980</span></div>
                <div className="mt-2 flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white"><span>Payable</span><span>Rs 2,208,878</span></div>
                <div className="mt-3 rounded-lg bg-amber-500 py-2 text-center text-xs font-bold text-slate-900">Complete sale</div>
            </div>
        </div>
    );
}

export default function Landing({ plans }) {
    const { auth } = usePage().props;
    const [mode, setMode] = useState('retail');
    const [yearly, setYearly] = useState(false);
    const [faq, setFaq] = useState(0);
    const [menu, setMenu] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    useReveal();

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener('scroll', onScroll);
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    useEffect(() => {
        const t = setInterval(() => setMode((m) => (m === 'retail' ? 'gold' : 'retail')), 7000);
        return () => clearInterval(t);
    }, []);

    const price = (p) => (yearly ? Math.round(p.price_monthly * 10) : Number(p.price_monthly));

    return (
        <div className="overflow-x-hidden bg-slate-950 text-slate-100">
            <Head title="Inventory, POS and gold jewellery software" />

            {/* Nav */}
            <header className={cx('fixed inset-x-0 top-0 z-50 transition', scrolled ? 'border-b border-white/10 bg-slate-950/80 backdrop-blur-xl' : 'bg-transparent')}>
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
                    <Logo light />
                    <nav className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex">
                        {NAV.map(([l, h]) => <a key={l} href={h} className="transition hover:text-white">{l}</a>)}
                    </nav>
                    <div className="hidden items-center gap-2 md:flex">
                        {auth?.user ? (
                            <Link href="/home" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100">Open dashboard</Link>
                        ) : (
                            <>
                                <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white">Sign in</Link>
                                <Link href="/register" className="group inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100">
                                    Start free trial <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                                </Link>
                            </>
                        )}
                    </div>
                    <button className="rounded-lg p-2 md:hidden" onClick={() => setMenu(!menu)}>{menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
                </div>
                {menu && (
                    <div className="border-t border-white/10 bg-slate-950/95 px-4 py-4 backdrop-blur-xl md:hidden">
                        {NAV.map(([l, h]) => <a key={l} href={h} onClick={() => setMenu(false)} className="block py-2 text-slate-300">{l}</a>)}
                        <div className="mt-3 flex gap-2">
                            <Link href="/login" className="flex-1 rounded-xl border border-white/15 py-2.5 text-center text-sm font-semibold">Sign in</Link>
                            <Link href="/register" className="flex-1 rounded-xl bg-white py-2.5 text-center text-sm font-semibold text-slate-900">Free trial</Link>
                        </div>
                    </div>
                )}
            </header>

            {/* Hero */}
            <section className="relative isolate pt-32 pb-20 sm:pt-40">
                <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
                <div className="animate-blob absolute -top-32 left-1/4 -z-10 h-[28rem] w-[28rem] rounded-full bg-indigo-600/30 blur-3xl" />
                <div className="animate-blob absolute top-20 right-0 -z-10 h-[24rem] w-[24rem] rounded-full bg-fuchsia-600/20 blur-3xl [animation-delay:-6s]" />
                <div className="animate-blob absolute top-96 left-0 -z-10 h-[20rem] w-[20rem] rounded-full bg-amber-500/15 blur-3xl [animation-delay:-12s]" />

                <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
                    <div className="reveal mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 backdrop-blur">
                        <span className="relative flex h-2 w-2"><span className="animate-ping-soft absolute inline-flex h-full w-full rounded-full bg-emerald-400" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
                        New: Gold jewellery mode with tola, masha and ratti
                    </div>
                    <h1 className="reveal mx-auto mt-6 max-w-4xl text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
                        Run your store like a <span className="text-shimmer">modern brand.</span>
                    </h1>
                    <p className="reveal mx-auto mt-6 max-w-2xl text-lg text-slate-400">
                        Fera StockPro brings POS, inventory, purchasing, multi-branch stock and reports into one fast, beautiful system. Built for retail stores and gold jewellers.
                    </p>
                    <div className="reveal mt-9 flex flex-wrap items-center justify-center gap-3">
                        <Link href="/register" className="group inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 px-7 py-3.5 font-semibold text-white shadow-2xl shadow-indigo-500/30 transition hover:shadow-indigo-500/50">
                            Start 14-day free trial <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                        </Link>
                        <Link href="/login" className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-7 py-3.5 font-semibold text-white backdrop-blur transition hover:bg-white/10">
                            <PlayCircle className="h-5 w-5" /> Try the live demo
                        </Link>
                    </div>
                    <p className="reveal mt-4 text-sm text-slate-500">No credit card required · Cancel any time · Setup in minutes</p>

                    {/* Product preview */}
                    <div className="reveal relative mx-auto mt-16 max-w-5xl">
                        <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-r from-indigo-500/30 via-fuchsia-500/20 to-amber-500/30 blur-2xl" />
                        <div className="rounded-[1.5rem] border border-white/10 bg-slate-900/80 p-3 shadow-2xl backdrop-blur-xl sm:p-4">
                            <div className="mb-3 flex items-center justify-between">
                                <div className="flex gap-1.5"><span className="h-3 w-3 rounded-full bg-rose-400/80" /><span className="h-3 w-3 rounded-full bg-amber-400/80" /><span className="h-3 w-3 rounded-full bg-emerald-400/80" /></div>
                                <div className="flex rounded-xl bg-white/5 p-1 text-xs font-semibold">
                                    {[['retail', 'Retail POS', Store], ['gold', 'Gold Jewellery', Gem]].map(([k, l, I]) => (
                                        <button key={k} onClick={() => setMode(k)} className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition', mode === k ? (k === 'gold' ? 'bg-amber-500 text-slate-900' : 'bg-indigo-500 text-white') : 'text-slate-400 hover:text-white')}>
                                            <I className="h-3.5 w-3.5" /> {l}
                                        </button>
                                    ))}
                                </div>
                                <div className="hidden w-16 sm:block" />
                            </div>
                            <div className="grid gap-3 lg:grid-cols-4">
                                <div className="hidden space-y-2 rounded-xl bg-white/5 p-3 text-left lg:block">
                                    {(mode === 'gold'
                                        ? [['Dashboard', TrendingUp], ['New Sale', ScanBarcode], ['Gold Rates', Sparkles], ['Old Gold', Recycle], ['Stock', Gem], ['Customers', Users]]
                                        : [['Dashboard', BarChart3], ['POS', ScanBarcode], ['Products', Package], ['Stock', Boxes], ['Purchases', ShoppingCart], ['Reports', TrendingUp]]
                                    ).map(([l, I], i) => (
                                        <div key={l} className={cx('flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs', i === 1 ? (mode === 'gold' ? 'bg-amber-500/20 text-amber-200' : 'bg-indigo-500/20 text-indigo-200') : 'text-slate-400')}>
                                            <I className="h-3.5 w-3.5" /> {l}
                                        </div>
                                    ))}
                                </div>
                                <div className="text-left lg:col-span-3">
                                    <div className="mb-3 grid grid-cols-3 gap-2">
                                        {(mode === 'gold'
                                            ? [['Today sales', 'Rs 4.8M', 'text-amber-300'], ['Fine gold stock', '1,284 g', 'text-amber-200'], ['Old gold today', '46.2 g', 'text-emerald-300']]
                                            : [['Today sales', '$4,812', 'text-emerald-300'], ['Orders', '126', 'text-indigo-300'], ['Low stock', '7 items', 'text-rose-300']]
                                        ).map(([l, v, c]) => (
                                            <div key={l} className="rounded-xl border border-white/10 bg-white/5 p-3">
                                                <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{l}</div>
                                                <div className={cx('mt-1 text-lg font-bold', c)}>{v}</div>
                                            </div>
                                        ))}
                                    </div>
                                    <div key={mode} className="animate-[fadeIn_.5s_ease]">{mode === 'gold' ? <GoldMock /> : <RetailMock />}</div>
                                    <div className="mt-3 flex h-20 items-end gap-1 rounded-xl border border-white/10 bg-white/5 p-3">
                                        {[38, 52, 41, 66, 58, 74, 69, 88, 61, 82, 95, 86, 72, 91].map((h, i) => (
                                            <div key={`${mode}-${i}`} className={cx('animate-grow-bar flex-1 rounded-t', mode === 'gold' ? 'bg-gradient-to-t from-amber-600 to-yellow-300' : 'bg-gradient-to-t from-indigo-600 to-violet-400')} style={{ height: `${h}%`, animationDelay: `${i * 50}ms` }} />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="animate-float-slow absolute -top-6 -right-4 hidden rounded-2xl border border-white/10 bg-slate-900/90 p-3 shadow-xl backdrop-blur md:block">
                            <div className="flex items-center gap-3">
                                <div className="rounded-xl bg-emerald-500/20 p-2 text-emerald-300"><Smartphone className="h-5 w-5" /></div>
                                <div className="text-left"><div className="text-sm font-semibold">Phone camera scanning</div><div className="text-xs text-slate-400">No extra hardware</div></div>
                            </div>
                        </div>
                        <div className="animate-float-slow absolute -bottom-8 -left-6 hidden rounded-2xl border border-white/10 bg-slate-900/90 p-3 shadow-xl backdrop-blur [animation-delay:-3s] md:block">
                            <div className="flex items-center gap-3">
                                <div className="rounded-xl bg-amber-500/20 p-2 text-amber-300"><Scale className="h-5 w-5" /></div>
                                <div className="text-left"><div className="text-sm font-semibold">1 tola 2 masha 3 ratti</div><div className="text-xs text-slate-400">= 13.9723 g, exact</div></div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Marquee */}
            <section className="border-y border-white/5 bg-white/[0.02] py-6">
                <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
                    <div className="animate-marquee flex w-max gap-12 text-sm font-semibold whitespace-nowrap text-slate-500">
                        {[...Array(2)].flatMap((_, k) =>
                            ['Grocery & convenience', 'Gold jewellers', 'Pharmacies', 'Electronics', 'Fashion boutiques', 'Mobile shops', 'Hardware stores', 'Cosmetics', 'Wholesale distributors', 'Bakeries'].map((t) => (
                                <span key={`${k}-${t}`} className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-indigo-400" /> {t}</span>
                            )),
                        )}
                    </div>
                </div>
            </section>

            {/* Stats */}
            <section className="py-20">
                <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 sm:px-6 lg:grid-cols-4">
                    {[
                        [<Counter key="a" to={60} suffix="+" />, 'Screens and workflows ready to use'],
                        [<Counter key="b" to={6} />, 'Weight units, from gram to ratti'],
                        [<Counter key="c" to={16} />, 'Permission modules per role'],
                        [<Counter key="d" to={100} suffix="%" />, 'Browser based, nothing to install'],
                    ].map(([v, l], i) => (
                        <div key={i} className="reveal rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-6 text-center" style={{ transitionDelay: `${i * 80}ms` }}>
                            <div className="text-4xl font-extrabold text-white sm:text-5xl">{v}</div>
                            <div className="mt-2 text-sm text-slate-400">{l}</div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Bento features */}
            <section id="features" className="py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                    <div className="reveal mx-auto max-w-2xl text-center">
                        <div className="text-sm font-semibold tracking-wider text-indigo-400 uppercase">Features</div>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Everything you need. Nothing you don't.</h2>
                        <p className="mt-4 text-slate-400">From the checkout counter to the back office, designed so a new cashier is comfortable on day one.</p>
                    </div>
                    <div className="mt-14 grid gap-4 md:grid-cols-4">
                        {BENTO.map((f, i) => (
                            <div key={f.title} className={cx('reveal group relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] p-7 transition hover:border-white/20 hover:bg-white/[0.05]', f.span)} style={{ transitionDelay: `${(i % 4) * 70}ms` }}>
                                <div className={cx('absolute -top-20 -right-20 h-56 w-56 rounded-full bg-gradient-to-br opacity-60 blur-3xl transition group-hover:opacity-100', f.tone)} />
                                <div className="relative">
                                    <div className="inline-flex rounded-2xl border border-white/10 bg-white/5 p-3"><f.icon className="h-6 w-6 text-white" /></div>
                                    <h3 className="mt-5 text-lg font-semibold text-white">{f.title}</h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.text}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Industries */}
            <section id="industries" className="py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                    <div className="reveal mx-auto max-w-2xl text-center">
                        <div className="text-sm font-semibold tracking-wider text-amber-400 uppercase">Built for your trade</div>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Two modes. One powerful platform.</h2>
                    </div>
                    <div className="mt-14 grid gap-6 lg:grid-cols-2">
                        <div className="reveal relative overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/15 via-slate-900 to-slate-950 p-8">
                            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200"><Store className="h-3.5 w-3.5" /> Retail mode</div>
                            <h3 className="mt-5 text-2xl font-bold">For shops, marts and distributors</h3>
                            <p className="mt-2 text-slate-400">Quantity based stock with multiple branches, purchase orders, invoices, returns and transfers.</p>
                            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                                {['Barcode POS with change', 'Low stock alerts', 'Purchase orders & suppliers', 'Branch transfers', 'Profit & loss', 'Customer balances'].map((t) => (
                                    <li key={t} className="flex items-center gap-2 text-sm text-slate-300"><Check className="h-4 w-4 text-indigo-400" /> {t}</li>
                                ))}
                            </ul>
                        </div>
                        <div className="reveal relative overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 p-8" style={{ transitionDelay: '100ms' }}>
                            <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200"><Gem className="h-3.5 w-3.5" /> Gold jewellery mode</div>
                            <h3 className="mt-5 text-2xl font-bold">For jewellers who need exact numbers</h3>
                            <p className="mt-2 text-slate-400">Every piece tracked individually with its weight, purity, composition and a transparent price breakdown.</p>
                            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                                {['Tola, masha, ratti, point', 'Daily gold & silver rates', 'Making & wastage charges', 'Old gold exchange', 'Customer ledger & credit', 'Karat, purity & solder'].map((t) => (
                                    <li key={t} className="flex items-center gap-2 text-sm text-slate-300"><Check className="h-4 w-4 text-amber-400" /> {t}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            {/* How it works */}
            <section className="py-20">
                <div className="mx-auto max-w-6xl px-4 sm:px-6">
                    <div className="reveal text-center">
                        <div className="text-sm font-semibold tracking-wider text-emerald-400 uppercase">Get started</div>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Live in three steps</h2>
                    </div>
                    <div className="relative mt-14 grid gap-6 md:grid-cols-3">
                        <div className="absolute top-10 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-indigo-500/0 via-indigo-500/50 to-indigo-500/0 md:block" />
                        {[
                            [Zap, 'Create your store', 'Sign up, choose your plan and get your own secure workspace in under a minute.'],
                            [Package, 'Add your products', 'Add items one by one, scan barcodes, or let our team import your full catalog.'],
                            [Wallet, 'Start selling', 'Open the POS on any device, invite your team and watch the dashboard come alive.'],
                        ].map(([I, t, d], i) => (
                            <div key={t} className="reveal relative rounded-3xl border border-white/10 bg-white/[0.03] p-7 text-center" style={{ transitionDelay: `${i * 100}ms` }}>
                                <div className="mx-auto grid h-20 w-20 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-500/30 to-violet-500/10">
                                    <I className="h-8 w-8 text-white" />
                                </div>
                                <div className="mt-5 text-xs font-bold text-indigo-300">STEP {i + 1}</div>
                                <h3 className="mt-1 text-lg font-semibold">{t}</h3>
                                <p className="mt-2 text-sm text-slate-400">{d}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section id="pricing" className="py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                    <div className="reveal mx-auto max-w-2xl text-center">
                        <div className="text-sm font-semibold tracking-wider text-fuchsia-400 uppercase">Pricing</div>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Simple, honest pricing</h2>
                        <p className="mt-4 text-slate-400">Every plan starts with a 14-day free trial.</p>
                        <div className="mt-8 inline-flex items-center rounded-2xl border border-white/10 bg-white/5 p-1 text-sm font-semibold">
                            <button onClick={() => setYearly(false)} className={cx('rounded-xl px-5 py-2 transition', !yearly ? 'bg-white text-slate-900' : 'text-slate-400')}>Monthly</button>
                            <button onClick={() => setYearly(true)} className={cx('flex items-center gap-2 rounded-xl px-5 py-2 transition', yearly ? 'bg-white text-slate-900' : 'text-slate-400')}>
                                Yearly <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">2 months free</span>
                            </button>
                        </div>
                    </div>
                    <div className="mt-14 grid gap-6 lg:grid-cols-3">
                        {plans.map((p, i) => (
                            <div key={p.id} className={cx('reveal relative rounded-3xl p-8 transition', p.is_popular ? 'border border-indigo-400/50 bg-gradient-to-b from-indigo-500/20 to-slate-900 shadow-2xl shadow-indigo-500/20 lg:-mt-4 lg:mb-4' : 'border border-white/10 bg-white/[0.03]')} style={{ transitionDelay: `${i * 90}ms` }}>
                                {p.is_popular && <span className="absolute -top-3 left-8 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1 text-xs font-bold text-white"><Star className="h-3 w-3" /> Most popular</span>}
                                <h3 className="text-lg font-semibold text-white">{p.name}</h3>
                                <div className="mt-5 flex items-baseline gap-1">
                                    <span className="text-5xl font-extrabold text-white">{money(price(p), '$', 0)}</span>
                                    <span className="text-slate-400">/{yearly ? 'year' : 'month'}</span>
                                </div>
                                <div className="mt-2 text-xs text-slate-500">{p.max_branches} branch{p.max_branches > 1 ? 'es' : ''} · {p.max_users} users · {Number(p.max_products).toLocaleString()} products</div>
                                <ul className="mt-7 space-y-3 text-sm text-slate-300">
                                    {(p.features || []).map((f) => <li key={f} className="flex gap-2.5"><Check className="h-4 w-4 shrink-0 text-emerald-400" />{f}</li>)}
                                </ul>
                                <Link href={`/register?plan=${p.id}`} className={cx('mt-8 block rounded-2xl px-4 py-3.5 text-center font-semibold transition', p.is_popular ? 'bg-white text-slate-900 hover:bg-slate-100' : 'border border-white/15 text-white hover:bg-white/10')}>
                                    Start free trial
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* FAQ */}
            <section id="faq" className="py-20">
                <div className="mx-auto max-w-3xl px-4 sm:px-6">
                    <div className="reveal text-center">
                        <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">Questions, answered</h2>
                    </div>
                    <div className="mt-12 space-y-3">
                        {FAQS.map(([q, a], i) => (
                            <div key={q} className="reveal overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                                <button onClick={() => setFaq(faq === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-semibold">
                                    {q}
                                    <ChevronDown className={cx('h-5 w-5 shrink-0 text-slate-400 transition', faq === i && 'rotate-180')} />
                                </button>
                                <div className={cx('grid transition-all duration-300', faq === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                                    <div className="overflow-hidden"><p className="px-6 pb-5 text-sm leading-relaxed text-slate-400">{a}</p></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="px-4 py-20 sm:px-6">
                <div className="reveal relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-10 text-center sm:p-16">
                    <div className="bg-grid absolute inset-0 opacity-30" />
                    <div className="relative">
                        <h2 className="mx-auto max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl">Ready to see your whole business in one place?</h2>
                        <p className="mx-auto mt-4 max-w-xl text-indigo-100">Start free today, or talk to Fera Solution for a guided setup. US office in Virginia, serving clients worldwide.</p>
                        <div className="mt-8 flex flex-wrap justify-center gap-3">
                            <Link href="/register" className="rounded-2xl bg-white px-7 py-3.5 font-semibold text-slate-900 shadow-xl hover:bg-slate-100">Start free trial</Link>
                            <a href="https://wa.me/13374455717" target="_blank" rel="noreferrer" className="rounded-2xl border border-white/30 bg-white/10 px-7 py-3.5 font-semibold text-white backdrop-blur hover:bg-white/20">WhatsApp (337) 445-5717</a>
                        </div>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-white/5 py-12">
                <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-4">
                    <div className="md:col-span-2">
                        <Logo light />
                        <p className="mt-4 max-w-sm text-sm text-slate-400">Inventory, POS and gold jewellery software by Fera Solution. US office in Virginia, serving businesses worldwide.</p>
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-white">Product</div>
                        <ul className="mt-3 space-y-2 text-sm text-slate-400">
                            {NAV.map(([l, h]) => <li key={l}><a href={h} className="hover:text-white">{l}</a></li>)}
                            <li><Link href="/login" className="hover:text-white">Live demo</Link></li>
                        </ul>
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-white">Fera Solution</div>
                        <ul className="mt-3 space-y-2 text-sm text-slate-400">
                            <li><a href="https://www.ferasolution.com" target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white"><Globe2 className="h-3.5 w-3.5" /> ferasolution.com</a></li>
                            <li><a href="https://www.facebook.com/FeraSolution" target="_blank" rel="noreferrer" className="hover:text-white">Facebook</a></li>
                            <li><a href="https://www.instagram.com/ferasolution" target="_blank" rel="noreferrer" className="hover:text-white">Instagram</a></li>
                            <li><a href="https://www.linkedin.com/company/ferasolution" target="_blank" rel="noreferrer" className="hover:text-white">LinkedIn</a></li>
                        </ul>
                    </div>
                </div>
                <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-2 border-t border-white/5 px-4 pt-6 text-xs text-slate-500 sm:flex-row sm:px-6">
                    <p>&copy; {new Date().getFullYear()} Fera Solution. All rights reserved.</p>
                    <p className="flex items-center gap-1.5"><Lock className="h-3 w-3" /> Secure cloud hosting · Data isolated per business</p>
                </div>
            </footer>
        </div>
    );
}

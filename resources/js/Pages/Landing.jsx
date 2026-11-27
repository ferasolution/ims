import { Head, Link, usePage } from '@inertiajs/react';
import {
    ScanBarcode, Store, ArrowLeftRight, ShieldCheck, BarChart3, Receipt, ShoppingCart, Printer, Check, Boxes, Smartphone, Cloud,
} from 'lucide-react';
import Logo from '@/Components/Logo';
import { money } from '@/lib/format';

const features = [
    { icon: ScanBarcode, title: 'Fast POS checkout', text: 'Scan with a USB scanner or phone camera, take cash, card or mobile payments and print receipts in seconds.' },
    { icon: Store, title: 'Multi-branch stock', text: 'Track every store and warehouse separately, with a live view of quantities across all locations.' },
    { icon: ArrowLeftRight, title: 'Stock transfers', text: 'Move goods between branches with full history, so every unit is accounted for.' },
    { icon: ShoppingCart, title: 'Purchases & suppliers', text: 'Raise purchase orders, receive goods into stock and track what you owe each supplier.' },
    { icon: Receipt, title: 'Invoices & returns', text: 'B2B invoices with due dates, partial payments, and returns that put stock back automatically.' },
    { icon: Printer, title: 'Barcode labels', text: 'Generate EAN-13, UPC or Code 128 barcodes and print shelf labels for any product.' },
    { icon: ShieldCheck, title: 'Roles & permissions', text: 'Admin, Manager and Staff roles out of the box, plus custom roles with module-level access.' },
    { icon: BarChart3, title: 'Reports that matter', text: 'Sales, profit and loss, best sellers, stock valuation, low stock and staff performance, exportable to CSV.' },
];

export default function Landing({ plans }) {
    const { auth } = usePage().props;
    return (
        <div className="bg-white">
            <Head title="Inventory & POS for retail stores" />
            <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
                    <Logo />
                    <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
                        <a href="#features" className="hover:text-slate-900">Features</a>
                        <a href="#pricing" className="hover:text-slate-900">Pricing</a>
                        <a href="#contact" className="hover:text-slate-900">Contact</a>
                    </nav>
                    <div className="flex items-center gap-2">
                        {auth?.user ? (
                            <Link href="/home" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Open dashboard</Link>
                        ) : (
                            <>
                                <Link href="/login" className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Sign in</Link>
                                <Link href="/register" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Start free trial</Link>
                            </>
                        )}
                    </div>
                </div>
            </header>

            <section className="relative overflow-hidden">
                <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.15),transparent_60%)]" />
                <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28">
                    <div>
                        <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
                            <Cloud className="h-3.5 w-3.5" /> Cloud inventory for retail and POS
                        </span>
                        <h1 className="mt-5 text-4xl leading-tight font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                            Know exactly what is on every shelf, <span className="text-brand-600">in every store.</span>
                        </h1>
                        <p className="mt-5 max-w-xl text-lg text-slate-600">
                            Fera StockPro brings your POS, purchasing, stock and reports into one simple system. Sell faster, reorder on time and stop losing money to stockouts and shrinkage.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Link href="/register" className="rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white shadow-lg shadow-brand-600/25 hover:bg-brand-700">Start 14-day free trial</Link>
                            <Link href="/login" className="rounded-xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50">Try the live demo</Link>
                        </div>
                        <p className="mt-4 text-sm text-slate-500">No credit card required. Set up in under 5 minutes.</p>
                    </div>

                    <div className="relative">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-900/10">
                            <div className="mb-3 flex items-center gap-1.5">
                                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                {[['Today sales', '$4,812.40', 'text-emerald-600'], ['Orders', '126', 'text-brand-600'], ['Low stock', '7 items', 'text-rose-600']].map(([l, v, c]) => (
                                    <div key={l} className="rounded-xl bg-slate-50 p-3">
                                        <div className="text-[11px] font-semibold text-slate-500 uppercase">{l}</div>
                                        <div className={`mt-1 text-lg font-bold ${c}`}>{v}</div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-3 flex h-36 items-end gap-1.5 rounded-xl bg-slate-50 p-3">
                                {[40, 55, 38, 70, 62, 80, 74, 92, 66, 85, 98, 88].map((h, i) => (
                                    <div key={i} className="flex-1 rounded-t-md bg-brand-500/80" style={{ height: `${h}%` }} />
                                ))}
                            </div>
                            <div className="mt-3 space-y-2">
                                {[['Coca-Cola Classic 12oz', '2 x $1.29'], ["Lay's Classic Chips 8oz", '1 x $4.49'], ['Horizon Organic Milk', '1 x $5.49']].map(([n, p]) => (
                                    <div key={n} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                                        <span className="flex items-center gap-2 text-slate-700"><Boxes className="h-4 w-4 text-slate-400" />{n}</span>
                                        <span className="font-semibold text-slate-800">{p}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="absolute -bottom-6 -left-6 hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:block">
                            <div className="flex items-center gap-3">
                                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600"><Smartphone className="h-5 w-5" /></div>
                                <div>
                                    <div className="text-sm font-semibold text-slate-800">Scan with your phone</div>
                                    <div className="text-xs text-slate-500">No extra hardware needed</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section id="features" className="border-t border-slate-100 bg-slate-50 py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                    <div className="mx-auto max-w-2xl text-center">
                        <h2 className="text-3xl font-bold tracking-tight text-slate-900">Everything a retail store needs</h2>
                        <p className="mt-3 text-slate-600">From the checkout counter to the back office, one system that your whole team can use on day one.</p>
                    </div>
                    <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {features.map((f) => (
                            <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6">
                                <div className="inline-flex rounded-xl bg-brand-50 p-2.5 text-brand-600"><f.icon className="h-5 w-5" /></div>
                                <h3 className="mt-4 font-semibold text-slate-900">{f.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section id="pricing" className="py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                    <div className="mx-auto max-w-2xl text-center">
                        <h2 className="text-3xl font-bold tracking-tight text-slate-900">Simple monthly pricing</h2>
                        <p className="mt-3 text-slate-600">Every plan starts with a 14-day free trial. Upgrade or cancel any time.</p>
                    </div>
                    <div className="mt-12 grid gap-6 lg:grid-cols-3">
                        {plans.map((p) => (
                            <div key={p.id} className={`relative rounded-2xl border bg-white p-8 ${p.is_popular ? 'border-brand-500 shadow-xl shadow-brand-600/10 ring-1 ring-brand-500' : 'border-slate-200'}`}>
                                {p.is_popular && <span className="absolute -top-3 left-8 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">Most popular</span>}
                                <h3 className="text-lg font-semibold text-slate-900">{p.name}</h3>
                                <div className="mt-4 flex items-baseline gap-1">
                                    <span className="text-4xl font-extrabold text-slate-900">{money(p.price_monthly).replace('.00', '')}</span>
                                    <span className="text-slate-500">/month</span>
                                </div>
                                <ul className="mt-6 space-y-3 text-sm text-slate-600">
                                    {(p.features || []).map((f) => (
                                        <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-500" />{f}</li>
                                    ))}
                                </ul>
                                <Link href={`/register?plan=${p.id}`} className={`mt-8 block rounded-xl px-4 py-3 text-center font-semibold ${p.is_popular ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`}>
                                    Start free trial
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section id="contact" className="bg-slate-900 py-16 text-white">
                <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 md:flex-row md:items-center">
                    <div>
                        <h2 className="text-2xl font-bold">Need a custom setup for your business?</h2>
                        <p className="mt-2 max-w-xl text-slate-300">Fera Solution can import your products, configure your stores and train your team. US office in Virginia, serving clients worldwide.</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <a href="https://wa.me/13374455717" target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-white hover:bg-emerald-600">WhatsApp (337) 445-5717</a>
                        <a href="https://www.ferasolution.com" target="_blank" rel="noreferrer" className="rounded-xl border border-white/20 px-5 py-3 font-semibold hover:bg-white/10">ferasolution.com</a>
                    </div>
                </div>
            </section>

            <footer className="border-t border-slate-100 py-8">
                <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-sm text-slate-500 sm:flex-row sm:px-6">
                    <Logo className="h-7 w-7" />
                    <p>&copy; {new Date().getFullYear()} Fera Solution. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}

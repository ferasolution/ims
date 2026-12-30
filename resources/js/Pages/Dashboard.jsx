import { Link, usePage } from '@inertiajs/react';
import { DollarSign, ShoppingBag, TrendingUp, Package, AlertTriangle, Wallet, Undo2, Truck, Stethoscope, CalendarClock, Landmark, Receipt } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Card, Empty, PageHeader, StatCard, StatusBadge } from '@/Components/ui';
import { dateTime, label, qty, useCurrency, usePermissions } from '@/lib/format';

const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899'];

export default function Dashboard({ stats, chart, topProducts, lowStock, paymentMix, recent, branchCompare, pharmacy = null, finance = true }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { auth, tenant } = usePage().props;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    return (
        <AppLayout title="Dashboard">
            <PageHeader title={`${greeting}, ${auth.user.name.split(' ')[0]}`} subtitle={`Here is how ${tenant.branch?.name ?? 'your store'} is doing.`} />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Today's sales" value={fmt(stats.today_sales)} hint={`${stats.today_orders} orders today`} icon={DollarSign} tone="green" />
                {finance && <StatCard label="Sales this month" value={fmt(stats.month_sales)} hint={`Returns ${fmt(stats.month_returns)}`} icon={ShoppingBag} tone="indigo" />}
                {finance && <StatCard label="Gross profit (month)" value={fmt(stats.month_profit)} hint={pharmacy ? 'Shop counter, revenue minus cost' : 'Revenue minus cost of goods'} icon={TrendingUp} tone="violet"/>}
                <StatCard label="Stock value (cost)" value={fmt(stats.stock_value)} hint={`${stats.products} active products`} icon={Package} tone="sky" />
            </div>

            {pharmacy && (
                <>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Link href={route('ph.clinic.index')}><StatCard label="Clinic today" value={fmt(pharmacy.clinic_today?.total)} hint={`${pharmacy.clinic_today?.n ?? 0} slips · ${pharmacy.clinic_today?.consults ?? 0} consultations`} icon={Stethoscope} tone="sky" /></Link>
                        {finance && <Link href={route('ph.reports.index', { type: 'combined' })}><StatCard label="Net profit (month)" value={fmt(pharmacy.month_net)} hint="Shop + clinic after all expenses" icon={TrendingUp} tone="green" /></Link>}
                        <Link href={route('ph.batches.index', { view: 'expired' })}><StatCard label="Expiry alerts" value={`${pharmacy.expired} expired · ${pharmacy.expiring} soon`} hint="Batches in stock" icon={CalendarClock} tone="rose" /></Link>
                        <Link href={route('ph.expenses.index')}><StatCard label="Expenses (month)" value={fmt(pharmacy.expenses_month)} hint={`Doctor payable ${fmt(pharmacy.doctor_payable)} · Suppliers ${fmt(pharmacy.supplier_due)}`} icon={Receipt} tone="amber" /></Link>
                    </div>
                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                        {pharmacy.accounts.map((a) => (
                            <Link key={a.id} href={route('ph.accounts.show', a.id)}><StatCard label={a.name} value={fmt(a.balance)} hint={label(a.type)} icon={a.type === 'cash' ? Wallet : Landmark} tone="indigo" /></Link>
                        ))}
                    </div>
                </>
            )}

            <div className={`mt-4 grid gap-4 sm:grid-cols-2 ${pharmacy ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
                <StatCard label="Purchases this month" value={fmt(stats.month_purchases)} icon={Truck} tone="amber" />
                <StatCard label="Customer receivables" value={fmt(stats.receivables)} hint={pharmacy ? 'All customers, incl. opening balances' : 'Unpaid invoice balances'} icon={Wallet} tone="rose" />
                {pharmacy && <Link href={route('ph.reports.index', { type: 'suppliers' })}><StatCard label="Supplier payables" value={fmt(pharmacy.supplier_due)} hint="All suppliers, incl. opening balances" icon={Truck} tone="rose" /></Link>}
                <StatCard label="Low stock items" value={tenant.low_stock_count} hint="At or below alert level" icon={AlertTriangle} tone="amber" />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-3">
                <Card title="Sales, last 30 days" className="xl:col-span-2">
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chart} margin={{ left: 0, right: 8, top: 8 }}>
                                <defs>
                                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                                        <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.25} />
                                        <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval={4} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`} width={48} />
                                <Tooltip formatter={(v, n) => [fmt(v), n === 'sales' ? 'Sales' : 'Profit']} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                <Area type="monotone" dataKey="sales" stroke="#6366f1" strokeWidth={2} fill="url(#g1)" />
                                <Area type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} fill="url(#g2)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card title="Payment methods (month)">
                    {paymentMix.length ? (
                        <>
                            <div className="h-48">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={paymentMix.map((p) => ({ name: label(p.payment_method), value: Number(p.total) }))} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={3}>
                                            {paymentMix.map((_, i) => (
                                                <Cell key={i} fill={COLORS[i % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="mt-2 space-y-1.5">
                                {paymentMix.map((p, i) => (
                                    <div key={p.payment_method} className="flex items-center justify-between text-sm">
                                        <span className="flex items-center gap-2 text-slate-600">
                                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                                            {label(p.payment_method)}
                                        </span>
                                        <span className="font-semibold text-slate-800">{fmt(p.total)}</span>
                                    </div>
                                ))}
                            </div>
                        </>
                    ) : (
                        <Empty title="No sales yet this month" />
                    )}
                </Card>
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-3">
                <Card title="Top products this month" padded={false}>
                    {topProducts.length ? (
                        <ul className="divide-y divide-slate-100">
                            {topProducts.map((p, i) => (
                                <li key={p.name} className="flex items-center gap-3 px-5 py-3">
                                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">{i + 1}</span>
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm font-medium text-slate-800">{p.name}</div>
                                        <div className="text-xs text-slate-500">{qty(p.qty)} sold</div>
                                    </div>
                                    <div className="text-sm font-semibold text-slate-800">{fmt(p.revenue)}</div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty title="No sales yet" />
                    )}
                </Card>

                <Card
                    title="Low stock alerts"
                    padded={false}
                    actions={can('stock.view') && <Link href={route('stock.index', { stock: 'low' })} className="text-xs font-semibold text-brand-600 hover:underline">View all</Link>}
                >
                    {lowStock.length ? (
                        <ul className="divide-y divide-slate-100">
                            {lowStock.map((p) => (
                                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                                    <div className="min-w-0">
                                        <div className="truncate text-sm font-medium text-slate-800">{p.name}</div>
                                        <div className="text-xs text-slate-500">{p.sku} · alert at {qty(p.alert_quantity)}</div>
                                    </div>
                                    <Badge color={Number(p.quantity) <= 0 ? 'red' : 'yellow'}>{qty(p.quantity)} left</Badge>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty title="All stocked up" text="No products are below their alert level." />
                    )}
                </Card>

                <Card
                    title="Recent sales"
                    padded={false}
                    actions={can('sales.view') && <Link href={route('sales.index')} className="text-xs font-semibold text-brand-600 hover:underline">View all</Link>}
                >
                    {recent.length ? (
                        <ul className="divide-y divide-slate-100">
                            {recent.map((s) => (
                                <li key={s.id}>
                                    <Link href={route('sales.show', s.id)} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                                        <div className="min-w-0">
                                            <div className="text-sm font-medium text-slate-800">{s.invoice_no}</div>
                                            <div className="truncate text-xs text-slate-500">
                                                {s.customer?.name ?? 'Walk-in customer'} · {dateTime(s.sale_date)}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm font-semibold text-slate-800">{fmt(s.grand_total)}</div>
                                            <StatusBadge status={s.payment_status} />
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty title="No sales yet" />
                    )}
                </Card>
            </div>

            {branchCompare.length > 1 && (
                <Card title="Branch performance this month" className="mt-6">
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={branchCompare}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                                <Tooltip formatter={(v) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                                <Bar dataKey="total" radius={[8, 8, 0, 0]}>
                                    {branchCompare.map((_, i) => (
                                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
            )}
        </AppLayout>
    );
}

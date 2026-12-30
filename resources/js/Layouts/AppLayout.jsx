import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    LayoutDashboard, ScanBarcode, Receipt, FilePlus2, Undo2, ShoppingCart, Truck, Package, Tags, Boxes, History,
    ArrowLeftRight, SlidersHorizontal, Printer, Users, UserCog, ShieldCheck, Store, Settings, BarChart3, Menu, X, MessageCircle,
    Bell, LogOut, ChevronDown, UserCircle2, Building2, Gem, TrendingUp, Recycle, Lock, Stethoscope, CalendarClock, Landmark, Wallet,
    Activity, HandCoins, ListChecks, ClipboardList, Pill,
} from 'lucide-react';
import { useState } from 'react';
import Flash from '@/Components/Flash';
import Logo from '@/Components/Logo';
import { cx } from '@/Components/ui';

const NAV = [
    { items: [
        { label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard', perm: 'dashboard.view' },
        { label: 'POS', icon: ScanBarcode, route: 'pos', perm: 'pos.view', badge: 'Sell' },
    ] },
    { title: 'Sales', items: [
        { label: 'Sales & Invoices', icon: Receipt, route: 'sales.index', perm: 'sales.view', match: ['sales.index', 'sales.show'] },
        { label: 'New Invoice', icon: FilePlus2, route: 'sales.create', perm: 'sales.create' },
        { label: 'Returns', icon: Undo2, route: 'returns.index', perm: 'returns.view', match: ['returns.*'] },
        { label: 'Customers', icon: Users, route: 'customers.index', perm: 'customers.view' },
    ] },
    { title: 'Purchasing', items: [
        { label: 'Purchases', icon: ShoppingCart, route: 'purchases.index', perm: 'purchases.view', match: ['purchases.*'] },
        { label: 'Suppliers', icon: Truck, route: 'suppliers.index', perm: 'suppliers.view' },
    ] },
    { title: 'Inventory', items: [
        { label: 'Products', icon: Package, route: 'products.index', perm: 'products.view', match: ['products.index', 'products.create', 'products.edit', 'products.show'] },
        { label: 'Categories & Brands', icon: Tags, route: 'catalog.index', params: { type: 'categories' }, perm: 'products.view', match: ['catalog.*'] },
        { label: 'Stock Levels', icon: Boxes, route: 'stock.index', perm: 'stock.view' },
        { label: 'Stock Movements', icon: History, route: 'stock.movements', perm: 'stock.view' },
        { label: 'Transfers', icon: ArrowLeftRight, route: 'transfers.index', perm: 'transfers.view', match: ['transfers.*'] },
        { label: 'Adjustments', icon: SlidersHorizontal, route: 'adjustments.index', perm: 'adjustments.view', match: ['adjustments.*'] },
        { label: 'Barcode Labels', icon: Printer, route: 'products.labels', perm: 'products.view' },
    ] },
    { title: 'Insights', items: [{ label: 'Reports', icon: BarChart3, route: 'reports.index', perm: 'reports.view', match: ['reports.*'] }] },
    { title: 'Administration', items: [
        { label: 'Users', icon: UserCog, route: 'users.index', perm: 'users.view' },
        { label: 'Roles & Permissions', icon: ShieldCheck, route: 'roles.index', perm: 'roles.view' },
        { label: 'Branches', icon: Store, route: 'branches.index', perm: 'branches.view' },
        { label: 'Settings', icon: Settings, route: 'settings.index', perm: 'settings.view' },
        { label: 'WhatsApp', icon: MessageCircle, route: 'whatsapp.index', perm: 'settings.view' },
    ] },
];

const JW_NAV = [
    { items: [
        { label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard', perm: 'dashboard.view' },
        { label: 'New Sale (POS)', icon: ScanBarcode, route: 'jw.pos', perm: 'pos.view', badge: 'Sell' },
        { label: 'Gold & Silver Rates', icon: TrendingUp, route: 'jw.rates.index', perm: 'rates.view' },
    ] },
    { title: 'Sales', items: [
        { label: 'Invoices', icon: Receipt, route: 'jw.invoices.index', perm: 'sales.view', match: ['jw.invoices.*'] },
        { label: 'Old Gold & Exchange', icon: Recycle, route: 'jw.oldgold.index', perm: 'oldgold.view', match: ['jw.oldgold.*'] },
        { label: 'Customers & Ledger', icon: Users, route: 'customers.index', perm: 'customers.view', match: ['customers.*', 'jw.ledger.*'] },
    ] },
    { title: 'Inventory', items: [
        { label: 'Jewellery Stock', icon: Gem, route: 'jw.items.index', perm: 'products.view', match: ['jw.items.index', 'jw.items.show', 'jw.items.edit'] },
        { label: 'Add Item', icon: FilePlus2, route: 'jw.items.create', perm: 'products.create' },
        { label: 'Categories', icon: Tags, route: 'catalog.index', params: { type: 'categories' }, perm: 'products.view', match: ['catalog.*'] },
        { label: 'Tags & Labels', icon: Printer, route: 'jw.items.labels', perm: 'products.view' },
        { label: 'Suppliers / Karigar', icon: Truck, route: 'suppliers.index', perm: 'suppliers.view' },
    ] },
    { title: 'Administration', items: [
        { label: 'Users', icon: UserCog, route: 'users.index', perm: 'users.view' },
        { label: 'Roles & Permissions', icon: ShieldCheck, route: 'roles.index', perm: 'roles.view' },
        { label: 'Branches', icon: Store, route: 'branches.index', perm: 'branches.view' },
        { label: 'Settings', icon: Settings, route: 'settings.index', perm: 'settings.view' },
        { label: 'WhatsApp', icon: MessageCircle, route: 'whatsapp.index', perm: 'settings.view' },
    ] },
];

const PH_NAV = [
    { items: [
        { label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard', perm: 'dashboard.view' },
        { label: 'Shop Billing (POS)', icon: ScanBarcode, route: 'pos', perm: 'pos.view', badge: 'Sell' },
        { label: 'Clinic Desk', icon: Stethoscope, route: 'ph.clinic.create', perm: 'clinic.create', badge: 'OPD', match: ['ph.clinic.create', 'ph.clinic.checkout'] },
    ] },
    { title: 'Clinic', items: [
        { label: 'Visits & Follow-ups', icon: ClipboardList, route: 'ph.clinic.index', perm: 'clinic.view', match: ['ph.clinic.index', 'ph.clinic.show'], alert: 'clinic' },
        { label: 'Doctors & Payouts', icon: HandCoins, route: 'ph.doctors.index', perm: 'clinic.edit' },
    ] },
    { title: 'Sales', items: [
        { label: 'Sales & Bills', icon: Receipt, route: 'sales.index', perm: 'sales.view', match: ['sales.index', 'sales.show'] },
        { label: 'Returns', icon: Undo2, route: 'returns.index', perm: 'returns.view', match: ['returns.*'] },
        { label: 'Customers', icon: Users, route: 'customers.index', perm: 'customers.view', match: ['customers.*', 'ph.statement.customer'] },
    ] },
    { title: 'Purchasing', items: [
        { label: 'Purchases', icon: ShoppingCart, route: 'purchases.index', perm: 'purchases.view', match: ['purchases.*'] },
        { label: 'Orders & Reorder', icon: ListChecks, route: 'ph.reorder.index', perm: 'purchases.view' },
        { label: 'Suppliers', icon: Truck, route: 'suppliers.index', perm: 'suppliers.view', match: ['suppliers.*', 'ph.statement.supplier'] },
    ] },
    { title: 'Inventory', items: [
        { label: 'Medicines', icon: Pill, route: 'products.index', perm: 'products.view', match: ['products.index', 'products.create', 'products.edit', 'products.show'] },
        { label: 'Categories', icon: Tags, route: 'catalog.index', params: { type: 'categories' }, perm: 'products.view', match: ['catalog.*'] },
        { label: 'Stock Levels', icon: Boxes, route: 'stock.index', perm: 'stock.view' },
        { label: 'Batches & Expiry', icon: CalendarClock, route: 'ph.batches.index', perm: 'stock.view', alert: 'expiring' },
        { label: 'Shop to Clinic', icon: ArrowLeftRight, route: 'transfers.index', perm: 'transfers.view', match: ['transfers.*'] },
        { label: 'Adjustments', icon: SlidersHorizontal, route: 'adjustments.index', perm: 'adjustments.view', match: ['adjustments.*'] },
        { label: 'Barcode Labels', icon: Printer, route: 'products.labels', perm: 'products.view' },
    ] },
    { title: 'Money', items: [
        { label: 'Cash & Bank', icon: Landmark, route: 'ph.accounts.index', perm: 'accounts.view', match: ['ph.accounts.*'] },
        { label: 'Expenses', icon: Wallet, route: 'ph.expenses.index', perm: 'expenses.view' },
        { label: 'Owner & Partners', icon: HandCoins, route: 'ph.partners.index', perm: 'settings.view' },
        { label: 'Reports', icon: BarChart3, route: 'ph.reports.index', perm: 'reports.view', match: ['ph.reports.*', 'reports.*'] },
    ] },
    { title: 'Administration', items: [
        { label: 'Activity Log', icon: Activity, route: 'ph.activity.index', perm: 'activity.view' },
        { label: 'Users', icon: UserCog, route: 'users.index', perm: 'users.view' },
        { label: 'Roles & Permissions', icon: ShieldCheck, route: 'roles.index', perm: 'roles.view' },
        { label: 'Branches', icon: Store, route: 'branches.index', perm: 'branches.view' },
        { label: 'Settings', icon: Settings, route: 'settings.index', perm: 'settings.view' },
        { label: 'WhatsApp', icon: MessageCircle, route: 'whatsapp.index', perm: 'settings.view' },
    ] },
];

function isActive(item) {
    const names = item.match ?? [item.route];
    return names.some((n) => route().current(n));
}

export default function AppLayout({ title, children, wide = false }) {
    const { auth, tenant } = usePage().props;
    const [open, setOpen] = useState(false);
    const [menu, setMenu] = useState(false);
    const can = (p) => auth?.permissions?.includes(p);
    const jewellery = tenant?.business_type === 'jewellery';
    const pharmacy = tenant?.business_type === 'pharmacy';
    const nav = jewellery ? JW_NAV : pharmacy ? PH_NAV : NAV;

    const sidebar = (
        <nav className="flex h-full flex-col">
            <div className="flex h-16 items-center px-5">
                <Link href={route('dashboard')}>
                    <Logo light />
                </Link>
            </div>
            <div className="mx-3 mb-3 rounded-xl bg-white/5 px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                    {tenant?.logo ? (
                        <img src={tenant.logo} className="h-8 w-8 rounded-lg bg-white object-contain" alt="" />
                    ) : (
                        <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500/20 text-sm font-bold text-brand-100">
                            {tenant?.name?.[0]}
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{tenant?.name}</div>
                        <div className="truncate text-xs text-slate-400">{tenant?.plan ?? 'No plan'} plan</div>
                    </div>
                </div>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
                {nav.map((group, gi) => {
                    const items = group.items.filter((i) => can(i.perm));
                    if (!items.length) return null;
                    return (
                        <div key={gi}>
                            {group.title && <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{group.title}</div>}
                            <div className="space-y-0.5">
                                {items.map((item) => {
                                    const active = isActive(item);
                                    return (
                                        <Link
                                            key={item.label}
                                            href={route(item.route, item.params)}
                                            onClick={() => setOpen(false)}
                                            className={cx(
                                                'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                                                active ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/5 hover:text-white',
                                            )}
                                        >
                                            <item.icon className={cx('h-4.5 w-4.5', active ? 'text-white' : 'text-slate-400 group-hover:text-white')} />
                                            <span className="flex-1">{item.label}</span>
                                            {item.alert === 'clinic' && tenant?.clinic_waiting > 0 && (
                                                <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300" title="Patients waiting for checkout">{tenant.clinic_waiting}</span>
                                            )}
                                            {item.alert === 'clinic' && tenant?.followups_due > 0 && (
                                                <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300" title="Follow-up reminders to send">{tenant.followups_due}</span>
                                            )}
                                            {item.alert === 'expiring' && tenant?.expiring_count > 0 && (
                                                <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">{tenant.expiring_count}</span>
                                            )}
                                            {item.badge && (
                                                <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 uppercase">{item.badge}</span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
            {tenant?.locked_branches?.length > 0 && (
                <div className="mx-3 mb-3 rounded-xl bg-white/5 px-3 py-2.5">
                    <div className="mb-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Other branches</div>
                    {tenant.locked_branches.map((b) => (
                        <div key={b} className="flex items-center justify-between py-0.5 text-xs text-slate-400">
                            <span>{b}</span>
                            <Lock className="h-3 w-3" />
                        </div>
                    ))}
                </div>
            )}
            <div className="border-t border-white/10 px-5 py-3 text-[11px] text-slate-500">
                Powered by <span className="font-semibold text-slate-400">Fera Solution</span>
            </div>
        </nav>
    );

    return (
        <div className="min-h-screen">
            <Head title={title} />
            <Flash />

            <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-64 bg-slate-900 lg:block">{sidebar}</aside>
            {open && (
                <div className="no-print fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-slate-900/60" onClick={() => setOpen(false)} />
                    <aside className="relative h-full w-72 bg-slate-900">
                        <button className="absolute top-4 right-3 text-slate-400" onClick={() => setOpen(false)}>
                            <X className="h-5 w-5" />
                        </button>
                        {sidebar}
                    </aside>
                </div>
            )}

            <div className="lg:pl-64">
                <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
                    <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)}>
                        <Menu className="h-5 w-5" />
                    </button>

                    <div className="flex items-center gap-2">
                        <Building2 className="hidden h-4 w-4 text-slate-400 sm:block" />
                        {auth?.user?.all_branches && tenant?.branches?.length > 1 ? (
                            <select
                                className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-3 text-sm font-medium text-slate-700 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
                                value={tenant.branch?.id ?? ''}
                                onChange={(e) => router.post(route('branch.switch'), { branch_id: e.target.value }, { preserveScroll: true })}
                            >
                                {tenant.branches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <span className="text-sm font-medium text-slate-700">{tenant?.branch?.name}</span>
                        )}
                    </div>

                    <div className="ml-auto flex items-center gap-2">
                        {tenant?.status === 'trial' && tenant?.trial_days_left !== null && (
                            <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 md:inline">
                                Trial: {tenant.trial_days_left} days left
                            </span>
                        )}
                        {pharmacy && can('clinic.create') && (
                            <Link href={route('ph.clinic.create')} className="hidden items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 sm:inline-flex">
                                <Stethoscope className="h-4 w-4" /> Clinic
                            </Link>
                        )}
                        {can('pos.view') && (
                            <Link href={route(jewellery ? 'jw.pos' : 'pos')} className="hidden items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 sm:inline-flex">
                                <ScanBarcode className="h-4 w-4" /> Open POS
                            </Link>
                        )}
                        {can('stock.view') && !jewellery && (
                            <Link
                                href={route('stock.index', { stock: 'low' })}
                                className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                                title="Low stock alerts"
                            >
                                <Bell className="h-5 w-5" />
                                {tenant?.low_stock_count > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                                        {tenant.low_stock_count > 99 ? '99+' : tenant.low_stock_count}
                                    </span>
                                )}
                            </Link>
                        )}
                        <div className="relative">
                            <button onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 hover:bg-slate-100">
                                <div className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                                    {auth?.user?.name?.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                                </div>
                                <div className="hidden text-left leading-tight sm:block">
                                    <div className="text-sm font-semibold text-slate-800">{auth?.user?.name}</div>
                                    <div className="text-xs text-slate-500">{auth?.user?.role}</div>
                                </div>
                                <ChevronDown className="h-4 w-4 text-slate-400" />
                            </button>
                            {menu && (
                                <>
                                    <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                                    <div className="absolute right-0 z-20 mt-2 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                                        <Link href={route('profile')} className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                                            <UserCircle2 className="h-4 w-4" /> My profile
                                        </Link>
                                        <Link
                                            href={route('logout')}
                                            method="post"
                                            as="button"
                                            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                                        >
                                            <LogOut className="h-4 w-4" /> Sign out
                                        </Link>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                <main className={cx('px-4 py-6 sm:px-6 lg:px-8', wide ? '' : 'mx-auto max-w-7xl')}>{children}</main>
            </div>
        </div>
    );
}

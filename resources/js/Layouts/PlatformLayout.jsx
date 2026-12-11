import { Head, Link, usePage } from '@inertiajs/react';
import { LayoutDashboard, Building, CreditCard, UserCircle2, LogOut, MessageCircle } from 'lucide-react';
import Flash from '@/Components/Flash';
import Logo from '@/Components/Logo';
import { cx } from '@/Components/ui';

const NAV = [
    { label: 'Overview', icon: LayoutDashboard, route: 'platform.dashboard' },
    { label: 'Stores', icon: Building, route: 'platform.tenants.index', match: 'platform.tenants.*' },
    { label: 'Plans & Pricing', icon: CreditCard, route: 'platform.plans.index' },
    { label: 'WhatsApp', icon: MessageCircle, route: 'platform.whatsapp' },
    { label: 'My Profile', icon: UserCircle2, route: 'platform.profile' },
];

export default function PlatformLayout({ title, children }) {
    const { auth } = usePage().props;
    return (
        <div className="min-h-screen bg-slate-50">
            <Head title={title} />
            <Flash />
            <header className="bg-slate-900">
                <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
                    <Logo light />
                    <span className="hidden rounded-md bg-amber-400/15 px-2 py-0.5 text-xs font-bold tracking-wide text-amber-300 uppercase sm:inline">Platform Owner</span>
                    <nav className="ml-4 hidden items-center gap-1 md:flex">
                        {NAV.map((n) => {
                            const active = route().current(n.match ?? n.route);
                            return (
                                <Link key={n.route} href={route(n.route)} className={cx('flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium', active ? 'bg-white/10 text-white' : 'text-slate-300 hover:text-white')}>
                                    <n.icon className="h-4 w-4" /> {n.label}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="ml-auto flex items-center gap-3 text-sm text-slate-300">
                        <span className="hidden sm:inline">{auth?.user?.name}</span>
                        <Link href={route('logout')} method="post" as="button" className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 hover:bg-white/10">
                            <LogOut className="h-4 w-4" /> Sign out
                        </Link>
                    </div>
                </div>
                <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
                    {NAV.map((n) => (
                        <Link key={n.route} href={route(n.route)} className="rounded-lg px-3 py-1.5 text-sm whitespace-nowrap text-slate-300">
                            {n.label}
                        </Link>
                    ))}
                </nav>
            </header>
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
        </div>
    );
}

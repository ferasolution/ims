import { Link, router, useForm } from '@inertiajs/react';
import { ShieldCheck, UserCog, User, Gem, Boxes } from 'lucide-react';
import { useState } from 'react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button, Input } from '@/Components/ui';

export default function Login({ demoAvailable, jewelleryDemo }) {
    const { data, setData, post, processing, errors } = useForm({ email: '', password: '', remember: true });
    const [demoBusy, setDemoBusy] = useState(null);

    const demo = (role) => {
        setDemoBusy(role);
        router.post('/login/demo', { role }, { onFinish: () => setDemoBusy(null) });
    };

    return (
        <GuestLayout
            title="Sign in"
            aside={
                <>
                    <h2 className="text-3xl font-bold">Run every store from one screen.</h2>
                    <p className="mt-4 max-w-md text-slate-300">POS, purchasing, stock transfers and reports for retail businesses with one or many locations.</p>
                    <ul className="mt-8 space-y-3 text-slate-200">
                        {['Barcode and QR scanning with any phone', 'Live stock across all branches', 'Role-based access for your team', 'Profit, stock and sales reports'].map((t) => (
                            <li key={t} className="flex items-center gap-3"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />{t}</li>
                        ))}
                    </ul>
                </>
            }
        >
            <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to your store account.</p>

            <form
                className="mt-8 space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    post('/login');
                }}
            >
                <Input label="Email" type="email" autoComplete="email" value={data.email} onChange={(e) => setData('email', e.target.value)} error={errors.email} autoFocus />
                <Input label="Password" type="password" autoComplete="current-password" value={data.password} onChange={(e) => setData('password', e.target.value)} error={errors.password} />
                <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input type="checkbox" checked={data.remember} onChange={(e) => setData('remember', e.target.checked)} className="rounded border-slate-300" /> Keep me signed in
                </label>
                <Button type="submit" className="w-full" size="lg" loading={processing}>
                    Sign in
                </Button>
            </form>

            {demoAvailable && (
                <div className="mt-8 rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 p-4">
                    <p className="text-sm font-semibold text-slate-800">Explore the live demo store</p>
                    <p className="mt-0.5 text-xs text-slate-500">Brooklyn Mart, 3 branches, 60 days of real-looking data. Each role sees different modules.</p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        {[['admin', 'Admin', ShieldCheck], ['manager', 'Manager', UserCog], ['staff', 'Cashier', User]].map(([role, name, Icon]) => (
                            <button
                                key={role}
                                onClick={() => demo(role)}
                                disabled={!!demoBusy}
                                className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700 disabled:opacity-50"
                            >
                                <Icon className="h-5 w-5" />
                                {demoBusy === role ? 'Opening...' : name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {jewelleryDemo && (
                <div className="mt-4 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Gem className="h-4 w-4 text-amber-600" /> Gold jewellery demo</p>
                    <p className="mt-0.5 text-xs text-slate-500">Al-Noor Jewellers, Karachi. Tola-masha-ratti weights, daily gold rates, old gold exchange, PKR.</p>
                    <div className="mt-3 grid grid-cols-4 gap-2">
                        {[['jw_owner', 'Owner', ShieldCheck], ['jw_manager', 'Manager', UserCog], ['jw_cashier', 'Cashier', User], ['jw_inventory', 'Stock', Boxes]].map(([role, name, Icon]) => (
                            <button key={role} onClick={() => demo(role)} disabled={!!demoBusy} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-700 hover:border-amber-400 hover:text-amber-700 disabled:opacity-50">
                                <Icon className="h-5 w-5" />
                                {demoBusy === role ? '...' : name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <p className="mt-8 text-center text-sm text-slate-500">
                New business?{' '}
                <Link href="/register" className="font-semibold text-brand-600 hover:underline">
                    Start your free trial
                </Link>
            </p>
        </GuestLayout>
    );
}

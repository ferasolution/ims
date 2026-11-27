import { Link, useForm } from '@inertiajs/react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button, Input, Select } from '@/Components/ui';
import { money } from '@/lib/format';

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export default function Register({ plans, selectedPlan }) {
    const { data, setData, post, processing, errors } = useForm({
        business_name: '', slug: '', phone: '', name: '', email: '', password: '', password_confirmation: '',
        plan_id: selectedPlan || plans.find((p) => p.slug === 'business')?.id || plans[0]?.id || '',
    });

    return (
        <GuestLayout
            title="Start your free trial"
            aside={
                <>
                    <h2 className="text-3xl font-bold">14 days free. Everything included.</h2>
                    <p className="mt-4 max-w-md text-slate-300">Your store gets its own secure workspace with a main branch, Admin, Manager and Staff roles ready to go.</p>
                    <div className="mt-8 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                        <p className="text-sm text-slate-300">Your store address will be</p>
                        <p className="mt-1 font-mono text-lg text-emerald-300 break-all">{window.location.host}/{data.slug || 'your-store'}</p>
                    </div>
                </>
            }
        >
            <h1 className="text-2xl font-bold text-slate-900">Create your store</h1>
            <p className="mt-1 text-sm text-slate-500">Takes less than a minute.</p>
            <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    post('/register');
                }}
            >
                <Input
                    label="Business name"
                    value={data.business_name}
                    onChange={(e) => {
                        const v = e.target.value;
                        setData((d) => ({ ...d, business_name: v, slug: d.slugTouched ? d.slug : slugify(v) }));
                    }}
                    error={errors.business_name}
                    placeholder="e.g. Sunrise Market"
                />
                <Input label="Store URL" value={data.slug} onChange={(e) => setData((d) => ({ ...d, slug: slugify(e.target.value), slugTouched: true }))} error={errors.slug} hint="Letters, numbers and dashes" />
                <div className="grid grid-cols-2 gap-3">
                    <Input label="Your name" value={data.name} onChange={(e) => setData('name', e.target.value)} error={errors.name} />
                    <Input label="Phone" value={data.phone} onChange={(e) => setData('phone', e.target.value)} error={errors.phone} />
                </div>
                <Input label="Work email" type="email" value={data.email} onChange={(e) => setData('email', e.target.value)} error={errors.email} />
                <div className="grid grid-cols-2 gap-3">
                    <Input label="Password" type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} error={errors.password} />
                    <Input label="Confirm password" type="password" value={data.password_confirmation} onChange={(e) => setData('password_confirmation', e.target.value)} />
                </div>
                <Select label="Plan" value={data.plan_id} onChange={(e) => setData('plan_id', e.target.value)} error={errors.plan_id} options={plans.map((p) => ({ value: p.id, label: `${p.name}, ${money(p.price_monthly)}/month after trial` }))} />
                <Button type="submit" className="w-full" size="lg" loading={processing}>
                    Create my store
                </Button>
            </form>
            <p className="mt-6 text-center text-sm text-slate-500">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link>
            </p>
        </GuestLayout>
    );
}

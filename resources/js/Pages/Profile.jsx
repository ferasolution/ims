import { useForm } from '@inertiajs/react';
import AppLayout from '@/Layouts/AppLayout';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Button, Card, Input, PageHeader } from '@/Components/ui';

export default function Profile({ profile, isPlatform }) {
    const Layout = isPlatform ? PlatformLayout : AppLayout;
    const { data, setData, put, processing, errors, reset } = useForm({ ...profile, current_password: '', password: '', password_confirmation: '' });
    const action = isPlatform ? route('platform.profile.update') : route('profile.update');

    return (
        <Layout title="My profile">
            <PageHeader title="My profile" subtitle="Update your name, email and password." />
            <form
                className="max-w-2xl"
                onSubmit={(e) => {
                    e.preventDefault();
                    put(action, { preserveScroll: true, onSuccess: () => reset('current_password', 'password', 'password_confirmation') });
                }}
            >
                <Card title="Account">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Name" value={data.name} onChange={(e) => setData('name', e.target.value)} error={errors.name} />
                        <Input label="Phone" value={data.phone ?? ''} onChange={(e) => setData('phone', e.target.value)} error={errors.phone} />
                        <Input className="sm:col-span-2" label="Email" type="email" value={data.email} onChange={(e) => setData('email', e.target.value)} error={errors.email} />
                    </div>
                </Card>
                <Card title="Change password" className="mt-6">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Input label="Current password" type="password" value={data.current_password} onChange={(e) => setData('current_password', e.target.value)} error={errors.current_password} />
                        <Input label="New password" type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} error={errors.password} />
                        <Input label="Confirm" type="password" value={data.password_confirmation} onChange={(e) => setData('password_confirmation', e.target.value)} />
                    </div>
                </Card>
                <div className="mt-6">
                    <Button type="submit" loading={processing}>Save changes</Button>
                </div>
            </form>
        </Layout>
    );
}

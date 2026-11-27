import { Head, Link } from '@inertiajs/react';
import Flash from '@/Components/Flash';
import Logo from '@/Components/Logo';

export default function GuestLayout({ title, children, aside }) {
    return (
        <div className="grid min-h-screen lg:grid-cols-2">
            <Head title={title} />
            <Flash />
            <div className="flex flex-col px-6 py-8 sm:px-12">
                <Link href="/">
                    <Logo />
                </Link>
                <div className="flex flex-1 items-center justify-center py-10">
                    <div className="w-full max-w-md">{children}</div>
                </div>
                <p className="text-xs text-slate-400">&copy; {new Date().getFullYear()} Fera Solution. All rights reserved.</p>
            </div>
            <div className="relative hidden overflow-hidden bg-slate-900 lg:block">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(99,102,241,0.45),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(16,185,129,0.25),transparent_50%)]" />
                <div className="relative flex h-full flex-col justify-center p-14 text-white">{aside}</div>
            </div>
        </div>
    );
}

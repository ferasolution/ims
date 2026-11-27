import { Link } from '@inertiajs/react';
import PlatformLayout from '@/Layouts/PlatformLayout';
import { Card, Empty, PageHeader, Pagination, SearchBox, Select, StatusBadge, Table, applyFilter } from '@/Components/ui';
import { date, money } from '@/lib/format';

export default function Tenants({ tenants, filters }) {
    return (
        <PlatformLayout title="Stores">
            <PageHeader title="Stores" subtitle="Every business registered on the platform." />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Name, URL or email" />
                    <Select value={filters.status ?? ''} onChange={(e) => applyFilter(filters, 'status', e.target.value)} placeholder="Any status" options={[{ value: 'trial', label: 'Trial' }, { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
                </div>
                {tenants.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Store</th><th className="th">Plan</th><th className="th">Status</th><th className="th text-right">Users</th><th className="th">Joined</th><th className="th">Trial ends</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {tenants.data.map((t) => (
                                <tr key={t.id} className="hover:bg-slate-50/60">
                                    <td className="td"><Link href={route('platform.tenants.show', t.slug)} className="font-semibold text-brand-600 hover:underline">{t.name}</Link><div className="text-xs text-slate-500">/{t.slug} · {t.email}</div></td>
                                    <td className="td">{t.plan ? `${t.plan.name} (${money(t.plan.price_monthly)})` : '-'}</td>
                                    <td className="td"><StatusBadge status={t.status} /></td>
                                    <td className="td text-right">{t.users_count}</td>
                                    <td className="td text-slate-600">{date(t.created_at)}</td>
                                    <td className="td text-slate-600">{t.status === 'trial' ? date(t.trial_ends_at) : '-'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title="No stores yet" />
                )}
                <Pagination meta={tenants} />
            </Card>
        </PlatformLayout>
    );
}

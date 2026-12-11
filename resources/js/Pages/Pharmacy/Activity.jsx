import { Fragment, useState } from 'react';
import { Lock } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Card, Input, PageHeader, Pagination, SearchBox, Select, Table, applyFilter } from '@/Components/ui';
import { dateTime } from '@/lib/format';

export default function Activity({ logs, filters, users, actions }) {
    const [open, setOpen] = useState(null);
    return (
        <AppLayout title="Activity log">
            <PageHeader title="Activity log" subtitle={<span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Every change to medicines, prices, settings, users, money and stock. Entries cannot be edited or deleted.</span>} />
            <Card padded={false}>
                <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
                    <SearchBox className="md:col-span-2" value={filters.search} params={filters} placeholder="Search what changed" />
                    <Select value={filters.user ?? ''} onChange={(e) => applyFilter(filters, 'user', e.target.value)} placeholder="All users" options={users.map((u) => ({ value: u.id, label: u.name }))} />
                    <Select value={filters.action ?? ''} onChange={(e) => applyFilter(filters, 'action', e.target.value)} placeholder="All areas" options={actions.map((a) => ({ value: a, label: a }))} />
                    <Input type="date" value={filters.from ?? ''} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                </div>
                <Table>
                    <thead className="bg-slate-50/70"><tr><th className="th">When</th><th className="th">User</th><th className="th">Area</th><th className="th">What happened</th><th className="th">IP</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {logs.data.map((l) => (
                            <Fragment key={l.id}>
                                <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(open === l.id ? null : l.id)}>
                                    <td className="td text-slate-600">{dateTime(l.created_at)}</td>
                                    <td className="td">{l.user?.name ?? 'System'}</td>
                                    <td className="td"><Badge color={l.action.includes('deleted') ? 'red' : l.action.includes('updated') || l.action.includes('settings') ? 'yellow' : 'blue'}>{l.action}</Badge></td>
                                    <td className="td whitespace-normal">{l.summary}</td>
                                    <td className="td text-xs text-slate-400">{l.ip}</td>
                                </tr>
                                {open === l.id && l.data && (
                                    <tr><td colSpan={5} className="bg-slate-50 px-4 py-3"><pre className="max-h-64 overflow-auto text-xs whitespace-pre-wrap text-slate-600">{JSON.stringify(l.data, null, 2)}</pre></td></tr>
                                )}
                            </Fragment>
                        ))}
                    </tbody>
                </Table>
                <Pagination meta={logs} />
            </Card>
        </AppLayout>
    );
}

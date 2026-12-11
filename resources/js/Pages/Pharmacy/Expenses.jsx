import { router, useForm } from '@inertiajs/react';
import { Plus, Trash2, Repeat } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, ConfirmDelete, Input, Modal, PageHeader, Pagination, Select, Table, applyFilter } from '@/Components/ui';
import { date, today, useCurrency, usePermissions } from '@/lib/format';

export default function Expenses({ expenses, byCategory, total, recurring, filters, categories, accounts, branches }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [open, setOpen] = useState(false);
    const f = useForm({ category: categories[0], expense_date: today(), amount: '', description: '', branch_id: branches[0]?.id ?? '', account_id: accounts.find((a) => a.type === 'cash')?.id ?? '' });
    const [rec, setRec] = useState(recurring?.length ? recurring : []);
    const monthlyFixed = rec.reduce((s, r) => s + Number(r.amount || 0), 0);

    return (
        <AppLayout title="Expenses">
            <PageHeader title="Expenses" subtitle={`${fmt(total)} in this period. Fixed monthly expenses (${fmt(monthlyFixed)}/month) are deducted automatically in profit reports.`} actions={can('expenses.create') && <Button icon={Plus} onClick={() => setOpen(true)}>Add expense</Button>} />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    <Card padded={false}>
                        <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
                            <Select value={filters.category ?? ''} onChange={(e) => applyFilter(filters, 'category', e.target.value)} placeholder="All categories" options={categories.map((c) => ({ value: c, label: c }))} />
                            <Select value={filters.branch ?? ''} onChange={(e) => applyFilter(filters, 'branch', e.target.value)} placeholder="Shop & clinic" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
                            <Input type="date" value={filters.from} onChange={(e) => applyFilter(filters, 'from', e.target.value)} />
                            <Input type="date" value={filters.to} onChange={(e) => applyFilter(filters, 'to', e.target.value)} />
                        </div>
                        <Table>
                            <thead className="bg-slate-50/70"><tr><th className="th">Date</th><th className="th">Category</th><th className="th">Branch</th><th className="th">Paid from</th><th className="th">Note</th><th className="th text-right">Amount</th><th className="th"></th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {expenses.data.map((e) => (
                                    <tr key={e.id}><td className="td">{date(e.expense_date)}</td><td className="td font-medium">{e.category}</td><td className="td text-slate-600">{e.branch?.name}</td><td className="td text-slate-600">{e.account?.name}</td><td className="td text-slate-500">{e.description}</td><td className="td text-right font-semibold">{fmt(e.amount)}</td>
                                        <td className="td text-right">{can('expenses.delete') && <ConfirmDelete url={route('ph.expenses.destroy', e.id)} message="The removal is recorded in the activity log." />}</td></tr>
                                ))}
                                {!expenses.data.length && <tr><td colSpan={7} className="td text-slate-500">No expenses in this period.</td></tr>}
                            </tbody>
                        </Table>
                        <Pagination meta={expenses} />
                    </Card>
                </div>
                <div className="space-y-6">
                    <Card title="By category" padded={false}>
                        <ul className="divide-y divide-slate-100">{byCategory.map((c) => <li key={c.category} className="flex justify-between px-5 py-2.5 text-sm"><span>{c.category}</span><span className="font-semibold">{fmt(c.total)}</span></li>)}</ul>
                    </Card>
                    <Card title={<span className="flex items-center gap-2"><Repeat className="h-4 w-4" /> Fixed monthly expenses</span>}>
                        <p className="mb-3 text-xs text-slate-500">Rent, salaries and other fixed costs. Reports deduct these every month automatically, pro-rated for part months.</p>
                        <div className="space-y-2">
                            {rec.map((r, i) => (
                                <div key={i} className="grid grid-cols-12 gap-1.5">
                                    <input className="input col-span-5 !py-1.5 text-sm" value={r.name} placeholder="Name" onChange={(e) => setRec(rec.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
                                    <input className="input col-span-3 !py-1.5 text-sm" value={r.amount} placeholder="Amount" onChange={(e) => setRec(rec.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))} />
                                    <select className="input col-span-3 !py-1.5 text-sm" value={r.branch} onChange={(e) => setRec(rec.map((x, k) => (k === i ? { ...x, branch: e.target.value } : x)))}><option value="shop">Shop</option><option value="clinic">Clinic</option><option value="both">Both</option></select>
                                    <button className="col-span-1" onClick={() => setRec(rec.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4 text-slate-400" /></button>
                                </div>
                            ))}
                        </div>
                        {can('settings.edit') && (
                            <div className="mt-3 flex justify-between">
                                <button className="text-xs font-semibold text-brand-600" onClick={() => setRec([...rec, { name: '', amount: '', branch: 'shop' }])}>+ Add fixed expense</button>
                                <Button size="sm" onClick={() => router.post(route('ph.expenses.recurring'), { recurring: rec }, { preserveScroll: true })}>Save</Button>
                            </div>
                        )}
                    </Card>
                </div>
            </div>
            <Modal open={open} onClose={() => setOpen(false)} title="Add expense" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); f.post(route('ph.expenses.store'), { preserveScroll: true, onSuccess: () => { setOpen(false); f.reset('amount', 'description'); } }); }}>
                    <Select label="Category" value={f.data.category} onChange={(e) => f.setData('category', e.target.value)} options={categories.map((c) => ({ value: c, label: c }))} />
                    <div className="grid grid-cols-2 gap-3">
                        <Input label="Amount" value={f.data.amount} onChange={(e) => f.setData('amount', e.target.value)} error={f.errors.amount} />
                        <Input label="Date" type="date" value={f.data.expense_date} onChange={(e) => f.setData('expense_date', e.target.value)} />
                    </div>
                    <Select label="Branch" value={f.data.branch_id} onChange={(e) => f.setData('branch_id', e.target.value)} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
                    <Select label="Paid from" value={f.data.account_id} onChange={(e) => f.setData('account_id', e.target.value)} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
                    <Input label="Note" value={f.data.description} onChange={(e) => f.setData('description', e.target.value)} />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={f.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

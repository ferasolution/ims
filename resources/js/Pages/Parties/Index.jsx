import { Link, useForm, usePage } from '@inertiajs/react';
import { Plus, Pencil, Mail, Phone, BookOpen } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, ConfirmDelete, Empty, Input, Modal, PageHeader, Pagination, SearchBox, Table, Textarea } from '@/Components/ui';
import { useCurrency, usePermissions } from '@/lib/format';

const BASE = { name: '', company: '', email: '', phone: '', address: '', tax_number: '', notes: '' };

export default function PartiesIndex({ type, parties, filters }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const jewellery = tenant?.business_type === 'jewellery';
    const pharmacy = tenant?.business_type === 'pharmacy';
    const EMPTY = pharmacy ? (type === 'customers' ? { ...BASE, code: '', discount_percent: '', age: '', gender: '', opening_balance: '' } : { ...BASE, is_local: false, opening_balance: '' }) : BASE;
    const [editing, setEditing] = useState(null);
    const form = useForm(EMPTY);
    const singular = type === 'suppliers' ? 'supplier' : 'customer';
    const title = type === 'suppliers' ? 'Suppliers' : 'Customers';

    const open = (p) => {
        form.clearErrors();
        form.setData(p ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, k === 'is_local' ? !!p[k] : (p[k] ?? '')])) : EMPTY);
        setEditing(p ?? {});
    };
    const save = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing?.id) form.put(route(`${type}.update`, editing.id), opts);
        else form.post(route(`${type}.store`), opts);
    };

    return (
        <AppLayout title={title}>
            <PageHeader
                title={title}
                subtitle={type === 'suppliers' ? 'Vendors you buy from, with what you owe them.' : 'Your customers, their purchases and open balances.'}
                actions={can(`${type}.create`) && <Button icon={Plus} onClick={() => open(null)}>Add {singular}</Button>}
            />
            <Card padded={false}>
                <div className="border-b border-slate-100 p-4"><SearchBox className="max-w-sm" value={filters.search} params={filters} placeholder={`Search ${type}`} /></div>
                {parties.data.length ? (
                    <Table>
                        <thead className="bg-slate-50/70">
                            <tr>
                                <th className="th">Name</th>
                                <th className="th">Contact</th>
                                <th className="th">Location</th>
                                <th className="th text-right">{type === 'suppliers' ? 'Purchases' : 'Orders'}</th>
                                <th className="th text-right">Total</th>
                                <th className="th text-right">Balance due</th>
                                <th className="th text-right"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {parties.data.map((p) => (
                                <tr key={p.id} className="hover:bg-slate-50/60">
                                    <td className="td">
                                        {pharmacy ? (
                                            <Link href={route(type === 'customers' ? 'ph.statement.customer' : 'ph.statement.supplier', p.id)} className="font-medium text-brand-600 hover:underline">{p.company || p.name}</Link>
                                        ) : jewellery && type === 'customers' ? (
                                            <Link href={route('jw.ledger.show', p.id)} className="font-medium text-brand-600 hover:underline">{p.company || p.name}</Link>
                                        ) : (
                                            <div className="font-medium text-slate-800">{p.company || p.name}</div>
                                        )}
                                        {p.company && <div className="text-xs text-slate-500">{p.name}</div>}
                                        {pharmacy && (
                                            <div className="mt-0.5 flex gap-1 text-xs">
                                                {p.code && <span className="rounded bg-slate-100 px-1.5 font-mono">{p.code}</span>}
                                                {Number(p.discount_percent) > 0 && <span className="rounded bg-emerald-50 px-1.5 font-semibold text-emerald-700">{Number(p.discount_percent)}% off</span>}
                                                {p.is_local && <span className="rounded bg-amber-50 px-1.5 font-semibold text-amber-700">Local market</span>}
                                            </div>
                                        )}
                                    </td>
                                    <td className="td text-xs text-slate-600">
                                        {p.email && <div className="flex items-center gap-1"><Mail className="h-3 w-3" />{p.email}</div>}
                                        {p.phone && <div className="flex items-center gap-1"><Phone className="h-3 w-3" />{p.phone}</div>}
                                    </td>
                                    <td className="td text-slate-600">{p.address || '-'}</td>
                                    <td className="td text-right">{p.orders_count}</td>
                                    <td className="td text-right">{fmt(p.orders_total)}</td>
                                    <td className={`td text-right font-semibold ${p.balance_due > 0 ? 'text-rose-600' : p.balance_due < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>{p.balance_due < 0 ? `${fmt(-p.balance_due)} credit` : fmt(p.balance_due)}</td>
                                    <td className="td text-right whitespace-nowrap">
                                        {pharmacy && <Button variant="ghost" size="sm" icon={BookOpen} href={route(type === 'customers' ? 'ph.statement.customer' : 'ph.statement.supplier', p.id)}>Ledger</Button>}
                                        {can(`${type}.edit`) && <Button variant="ghost" size="sm" icon={Pencil} onClick={() => open(p)}>Edit</Button>}
                                        {can(`${type}.delete`) && <ConfirmDelete url={route(`${type}.destroy`, p.id)} message="Past transactions keep their history." />}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                ) : (
                    <Empty title={`No ${type} yet`} action={can(`${type}.create`) && <Button icon={Plus} onClick={() => open(null)}>Add {singular}</Button>} />
                )}
                <Pagination meta={parties} />
            </Card>

            <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${singular}` : `New ${singular}`}>
                <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                    <Input label="Contact name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} autoFocus />
                    <Input label="Company" value={form.data.company} onChange={(e) => form.setData('company', e.target.value)} error={form.errors.company} />
                    <Input label="Email" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} error={form.errors.email} />
                    <Input label="Phone" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} error={form.errors.phone} />
                    <Input label="Address" value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} error={form.errors.address} />
                    <Input label={pharmacy ? 'NTN / CNIC' : 'Tax ID / EIN'} value={form.data.tax_number} onChange={(e) => form.setData('tax_number', e.target.value)} error={form.errors.tax_number} />
                    {pharmacy && type === 'customers' && (
                        <>
                            <Input label="Customer code" value={form.data.code ?? ''} onChange={(e) => form.setData('code', e.target.value)} error={form.errors.code} hint="Leave empty to auto-generate" />
                            <Input label="Discount %" value={form.data.discount_percent ?? ''} onChange={(e) => form.setData('discount_percent', e.target.value)} error={form.errors.discount_percent} hint="Applied automatically at the counter" />
                            <Input label="Age" value={form.data.age ?? ''} onChange={(e) => form.setData('age', e.target.value)} error={form.errors.age} />
                            <div>
                                <label className="label">Gender</label>
                                <select className="input" value={form.data.gender ?? ''} onChange={(e) => form.setData('gender', e.target.value)}><option value="">-</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select>
                            </div>
                        </>
                    )}
                    {pharmacy && (
                        <Input label="Opening balance" value={form.data.opening_balance ?? ''} onChange={(e) => form.setData('opening_balance', e.target.value.replace(/[^0-9.-]/g, ''))} error={form.errors.opening_balance}
                            hint={type === 'customers' ? 'Amount this customer already owed you before using the system' : 'Amount you already owed this supplier before using the system'} />
                    )}
                    {pharmacy && type === 'suppliers' && (
                        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!form.data.is_local} onChange={(e) => form.setData('is_local', e.target.checked)} /> Local market supplier (for market purchases)</label>
                    )}
                    <Textarea className="sm:col-span-2" label="Notes" value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                    <div className="flex justify-end gap-2 sm:col-span-2">
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" loading={form.processing}>Save</Button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}

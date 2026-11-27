import { Link, useForm, usePage } from '@inertiajs/react';
import { Plus, Pencil, Mail, Phone } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, ConfirmDelete, Empty, Input, Modal, PageHeader, Pagination, SearchBox, Table, Textarea } from '@/Components/ui';
import { useCurrency, usePermissions } from '@/lib/format';

const EMPTY = { name: '', company: '', email: '', phone: '', address: '', tax_number: '', notes: '' };

export default function PartiesIndex({ type, parties, filters }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const jewellery = tenant?.business_type === 'jewellery';
    const [editing, setEditing] = useState(null);
    const form = useForm(EMPTY);
    const singular = type === 'suppliers' ? 'supplier' : 'customer';
    const title = type === 'suppliers' ? 'Suppliers' : 'Customers';

    const open = (p) => {
        form.clearErrors();
        form.setData(p ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] ?? ''])) : EMPTY);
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
                                        {jewellery && type === 'customers' ? (
                                            <Link href={route('jw.ledger.show', p.id)} className="font-medium text-brand-600 hover:underline">{p.company || p.name}</Link>
                                        ) : (
                                            <div className="font-medium text-slate-800">{p.company || p.name}</div>
                                        )}
                                        {p.company && <div className="text-xs text-slate-500">{p.name}</div>}
                                    </td>
                                    <td className="td text-xs text-slate-600">
                                        {p.email && <div className="flex items-center gap-1"><Mail className="h-3 w-3" />{p.email}</div>}
                                        {p.phone && <div className="flex items-center gap-1"><Phone className="h-3 w-3" />{p.phone}</div>}
                                    </td>
                                    <td className="td text-slate-600">{p.address || '-'}</td>
                                    <td className="td text-right">{p.orders_count}</td>
                                    <td className="td text-right">{fmt(p.orders_total)}</td>
                                    <td className={`td text-right font-semibold ${p.balance_due > 0 ? 'text-rose-600' : p.balance_due < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>{p.balance_due < 0 ? `${fmt(-p.balance_due)} credit` : fmt(p.balance_due)}</td>
                                    <td className="td text-right">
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
                    <Input label="Tax ID / EIN" value={form.data.tax_number} onChange={(e) => form.setData('tax_number', e.target.value)} error={form.errors.tax_number} />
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

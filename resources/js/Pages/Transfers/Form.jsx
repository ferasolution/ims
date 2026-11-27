import { useForm, usePage } from '@inertiajs/react';
import { Trash2, ArrowRight } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ProductPicker from '@/Components/ProductPicker';
import { Button, Card, Empty, Input, PageHeader, Select, Table, Textarea } from '@/Components/ui';
import { qty, today } from '@/lib/format';

export default function TransferForm({ branches, canPickSource }) {
    const { tenant } = usePage().props;
    const { data, setData, post, processing, errors } = useForm({
        from_branch_id: tenant.branch?.id ?? '', to_branch_id: branches.find((b) => b.id !== tenant.branch?.id)?.id ?? '', transfer_date: today(), items: [], notes: '',
    });

    const add = (p) => {
        if (data.items.find((i) => i.product_id === p.id)) return;
        setData('items', [...data.items, { product_id: p.id, name: p.name, sku: p.sku, stock: Number(p.stock), quantity: 1 }]);
    };
    const update = (idx, v) => setData('items', data.items.map((i, k) => (k === idx ? { ...i, quantity: v } : i)));

    return (
        <AppLayout title="New transfer">
            <PageHeader title="New stock transfer" subtitle="Stock leaves the source branch and arrives at the destination immediately." back={route('transfers.index')} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    post(route('transfers.store'));
                }}
                className="grid gap-6 lg:grid-cols-3"
            >
                <Card title="Items" className="lg:col-span-2">
                    <ProductPicker onSelect={add} branchId={data.from_branch_id} />
                    {data.items.length ? (
                        <Table className="-mx-5 mt-4">
                            <thead className="bg-slate-50/70"><tr><th className="th">Product</th><th className="th text-right">Available</th><th className="th w-32">Transfer qty</th><th className="th w-10"></th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.items.map((i, idx) => (
                                    <tr key={i.product_id}>
                                        <td className="td"><div className="font-medium">{i.name}</div><div className="text-xs text-slate-500">{i.sku}</div></td>
                                        <td className="td text-right">{qty(i.stock)}</td>
                                        <td className="td"><input className={`input ${Number(i.quantity) > i.stock ? 'border-rose-400' : ''}`} type="number" min="0" step="0.01" value={i.quantity} onChange={(e) => update(idx, e.target.value)} /></td>
                                        <td className="td"><button type="button" onClick={() => setData('items', data.items.filter((_, k) => k !== idx))} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    ) : (
                        <Empty title="No items yet" text="Search or scan the products you are sending." />
                    )}
                    {errors.items && <p className="mt-2 text-sm text-rose-600">{errors.items}</p>}
                </Card>
                <div className="space-y-6">
                    <Card title="Route">
                        <div className="space-y-4">
                            <Select label="From" value={data.from_branch_id} disabled={!canPickSource} onChange={(e) => setData((d) => ({ ...d, from_branch_id: e.target.value, items: [] }))} options={branches.map((b) => ({ value: b.id, label: b.name }))} error={errors.from_branch_id} />
                            <div className="flex justify-center"><ArrowRight className="h-5 w-5 rotate-90 text-slate-400" /></div>
                            <Select label="To" value={data.to_branch_id} onChange={(e) => setData('to_branch_id', e.target.value)} placeholder="Select branch" options={branches.filter((b) => String(b.id) !== String(data.from_branch_id)).map((b) => ({ value: b.id, label: b.name }))} error={errors.to_branch_id} />
                            <Input label="Date" type="date" value={data.transfer_date} onChange={(e) => setData('transfer_date', e.target.value)} />
                            <Textarea label="Notes" value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </div>
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={!data.items.length}>Complete transfer</Button>
                </div>
            </form>
        </AppLayout>
    );
}

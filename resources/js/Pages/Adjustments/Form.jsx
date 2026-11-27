import { useForm } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ProductPicker from '@/Components/ProductPicker';
import { Button, Card, Empty, Input, PageHeader, Select, Table, Textarea } from '@/Components/ui';
import { qty, today } from '@/lib/format';

export default function AdjustmentForm({ reasons }) {
    const { data, setData, post, processing, errors } = useForm({ adjustment_date: today(), reason: 'damaged', items: [], notes: '' });
    const add = (p) => {
        if (data.items.find((i) => i.product_id === p.id)) return;
        setData('items', [...data.items, { product_id: p.id, name: p.name, sku: p.sku, stock: Number(p.stock), type: 'subtract', quantity: 1 }]);
    };
    const update = (idx, key, v) => setData('items', data.items.map((i, k) => (k === idx ? { ...i, [key]: v } : i)));

    return (
        <AppLayout title="New adjustment">
            <PageHeader title="New stock adjustment" subtitle="Correct stock for the current branch." back={route('adjustments.index')} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    post(route('adjustments.store'));
                }}
                className="grid gap-6 lg:grid-cols-3"
            >
                <Card title="Items" className="lg:col-span-2">
                    <ProductPicker onSelect={add} />
                    {data.items.length ? (
                        <Table className="-mx-5 mt-4">
                            <thead className="bg-slate-50/70"><tr><th className="th">Product</th><th className="th text-right">Current</th><th className="th w-36">Action</th><th className="th w-28">Qty</th><th className="th text-right">New</th><th className="th w-10"></th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.items.map((i, idx) => {
                                    const next = i.stock + (i.type === 'add' ? 1 : -1) * Number(i.quantity || 0);
                                    return (
                                        <tr key={i.product_id}>
                                            <td className="td"><div className="font-medium">{i.name}</div><div className="text-xs text-slate-500">{i.sku}</div></td>
                                            <td className="td text-right">{qty(i.stock)}</td>
                                            <td className="td">
                                                <select className="input" value={i.type} onChange={(e) => update(idx, 'type', e.target.value)}>
                                                    <option value="subtract">Remove (-)</option>
                                                    <option value="add">Add (+)</option>
                                                </select>
                                            </td>
                                            <td className="td"><input className="input" type="number" min="0" step="0.01" value={i.quantity} onChange={(e) => update(idx, 'quantity', e.target.value)} /></td>
                                            <td className={`td text-right font-semibold ${next < 0 ? 'text-rose-600' : ''}`}>{qty(next)}</td>
                                            <td className="td"><button type="button" onClick={() => setData('items', data.items.filter((_, k) => k !== idx))} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    ) : (
                        <Empty title="No items yet" text="Search or scan the products to adjust." />
                    )}
                    {errors.items && <p className="mt-2 text-sm text-rose-600">{errors.items}</p>}
                </Card>
                <div className="space-y-6">
                    <Card title="Details">
                        <div className="space-y-4">
                            <Select label="Reason" value={data.reason} onChange={(e) => setData('reason', e.target.value)} options={Object.entries(reasons).map(([value, label]) => ({ value, label }))} />
                            <Input label="Date" type="date" value={data.adjustment_date} onChange={(e) => setData('adjustment_date', e.target.value)} />
                            <Textarea label="Notes" value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </div>
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={!data.items.length}>Save adjustment</Button>
                </div>
            </form>
        </AppLayout>
    );
}

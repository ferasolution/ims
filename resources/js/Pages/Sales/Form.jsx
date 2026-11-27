import { useForm } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ProductPicker from '@/Components/ProductPicker';
import { Button, Card, Empty, Input, PageHeader, Select, Table, Textarea } from '@/Components/ui';
import { qty, today, useCurrency } from '@/lib/format';

const in30 = () => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
};

export default function SaleForm({ customers }) {
    const fmt = useCurrency();
    const { data, setData, post, processing, errors } = useForm({
        customer_id: '', sale_date: today(), due_date: in30(), items: [], discount: '', paid_amount: '', payment_method: 'bank', notes: '',
    });

    const add = (p) => {
        if (data.items.find((i) => i.product_id === p.id)) {
            setData('items', data.items.map((i) => (i.product_id === p.id ? { ...i, quantity: Number(i.quantity) + 1 } : i)));
        } else {
            setData('items', [...data.items, { product_id: p.id, name: p.name, sku: p.sku, stock: Number(p.stock), tax_rate: Number(p.tax_rate), quantity: 1, unit_price: Number(p.price) }]);
        }
    };
    const update = (idx, key, value) => setData('items', data.items.map((i, k) => (k === idx ? { ...i, [key]: value } : i)));
    const remove = (idx) => setData('items', data.items.filter((_, k) => k !== idx));

    const subtotal = data.items.reduce((a, i) => a + Number(i.quantity || 0) * Number(i.unit_price || 0), 0);
    const tax = data.items.reduce((a, i) => a + (Number(i.quantity || 0) * Number(i.unit_price || 0) * i.tax_rate) / 100, 0);
    const total = subtotal + tax - Number(data.discount || 0);

    return (
        <AppLayout title="New invoice">
            <PageHeader title="New invoice" subtitle="Bill a customer, with payment terms and partial payments." back={route('sales.index')} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    post(route('sales.store'));
                }}
                className="grid gap-6 lg:grid-cols-3"
            >
                <div className="space-y-6 lg:col-span-2">
                    <Card title="Items">
                        <ProductPicker onSelect={add} />
                        {data.items.length ? (
                            <Table className="-mx-5 mt-4">
                                <thead className="bg-slate-50/70">
                                    <tr><th className="th">Product</th><th className="th w-28">Qty</th><th className="th w-32">Unit price</th><th className="th text-right">Tax</th><th className="th text-right">Subtotal</th><th className="th w-10"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.items.map((i, idx) => {
                                        const over = Number(i.quantity) > i.stock;
                                        return (
                                            <tr key={i.product_id}>
                                                <td className="td">
                                                    <div className="font-medium text-slate-800">{i.name}</div>
                                                    <div className={`text-xs ${over ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>{i.sku} · {qty(i.stock)} available</div>
                                                </td>
                                                <td className="td"><input className={`input ${over ? 'border-rose-400' : ''}`} type="number" step="0.01" min="0" value={i.quantity} onChange={(e) => update(idx, 'quantity', e.target.value)} /></td>
                                                <td className="td"><input className="input" type="number" step="0.01" min="0" value={i.unit_price} onChange={(e) => update(idx, 'unit_price', e.target.value)} /></td>
                                                <td className="td text-right text-slate-500">{i.tax_rate}%</td>
                                                <td className="td text-right font-semibold">{fmt(i.quantity * i.unit_price)}</td>
                                                <td className="td"><button type="button" onClick={() => remove(idx)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </Table>
                        ) : (
                            <Empty title="No items yet" text="Search or scan products to add them to this invoice." />
                        )}
                        {errors.items && <p className="mt-2 text-sm text-rose-600">{errors.items}</p>}
                    </Card>
                    <Card title="Notes">
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} placeholder="Shown on the invoice" />
                    </Card>
                </div>
                <div className="space-y-6">
                    <Card title="Invoice">
                        <div className="space-y-4">
                            <Select label="Customer" value={data.customer_id} onChange={(e) => setData('customer_id', e.target.value)} error={errors.customer_id} placeholder="Select customer" options={customers.map((c) => ({ value: c.id, label: c.company ? `${c.company} (${c.name})` : c.name }))} />
                            <div className="grid grid-cols-2 gap-3">
                                <Input label="Invoice date" type="date" value={data.sale_date} onChange={(e) => setData('sale_date', e.target.value)} error={errors.sale_date} />
                                <Input label="Due date" type="date" value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} error={errors.due_date} />
                            </div>
                        </div>
                    </Card>
                    <Card title="Totals & payment">
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span>{fmt(subtotal)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-600">Sales tax</span><span>{fmt(tax)}</span></div>
                            <Input label="Discount ($)" type="number" step="0.01" value={data.discount} onChange={(e) => setData('discount', e.target.value)} />
                            <div className="flex justify-between border-t border-slate-100 pt-3 text-lg font-bold"><span>Total</span><span>{fmt(total)}</span></div>
                            <div className="grid grid-cols-2 gap-3">
                                <Input label="Paid now" type="number" step="0.01" value={data.paid_amount} onChange={(e) => setData('paid_amount', e.target.value)} />
                                <Select label="Method" value={data.payment_method} onChange={(e) => setData('payment_method', e.target.value)} options={[{ value: 'bank', label: 'Bank / ACH' }, { value: 'check', label: 'Check' }, { value: 'card', label: 'Card' }, { value: 'cash', label: 'Cash' }, { value: 'mobile', label: 'Mobile' }]} />
                            </div>
                            <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setData('paid_amount', total.toFixed(2))}>Paid in full</button>
                        </div>
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={!data.items.length}>Create invoice</Button>
                </div>
            </form>
        </AppLayout>
    );
}

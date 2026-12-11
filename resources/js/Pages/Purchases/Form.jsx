import { useForm, usePage } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ProductPicker from '@/Components/ProductPicker';
import { Button, Card, Empty, Input, PageHeader, Select, Table, Textarea } from '@/Components/ui';
import { qty, today, useCurrency } from '@/lib/format';

export default function PurchaseForm({ suppliers, nextReference }) {
    const fmt = useCurrency();
    const { tenant } = usePage().props;
    const pharmacy = tenant?.business_type === 'pharmacy';
    const { data, setData, post, processing, errors } = useForm({
        supplier_id: '', purchase_date: today(), status: 'received', items: [], discount: '', shipping: '', paid_amount: '', payment_method: pharmacy ? 'cash' : 'bank', notes: '',
    });

    const add = (p) => {
        if (!pharmacy && data.items.find((i) => i.product_id === p.id)) {
            setData('items', data.items.map((i) => (i.product_id === p.id ? { ...i, quantity: Number(i.quantity) + 1 } : i)));
        } else {
            setData('items', [...data.items, { product_id: p.id, name: [p.name, p.potency].filter(Boolean).join(' '), sku: p.sku, stock: p.stock, quantity: 1, unit_cost: Number(p.cost_price), batch_no: '', mfg_date: '', exp_date: '' }]);
        }
    };
    const update = (idx, key, value) => setData('items', data.items.map((i, k) => (k === idx ? { ...i, [key]: value } : i)));
    const remove = (idx) => setData('items', data.items.filter((_, k) => k !== idx));

    const subtotal = data.items.reduce((a, i) => a + Number(i.quantity || 0) * Number(i.unit_cost || 0), 0);
    const total = subtotal - Number(data.discount || 0) + Number(data.shipping || 0);

    return (
        <AppLayout title="New purchase">
            <PageHeader title="New purchase" subtitle={`Reference ${nextReference}`} back={route('purchases.index')} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    post(route('purchases.store'));
                }}
                className="grid gap-6 lg:grid-cols-3"
            >
                <div className="space-y-6 lg:col-span-2">
                    <Card title="Items">
                        <ProductPicker onSelect={add} priceField="cost_price" />
                        {errors.items && <p className="mt-2 text-sm text-rose-600">{errors.items}</p>}
                        {data.items.length ? (
                            <Table className="-mx-5 mt-4">
                                <thead className="bg-slate-50/70">
                                    <tr><th className="th">Product</th><th className="th w-28">Qty</th><th className="th w-32">Unit cost</th><th className="th text-right">Subtotal</th><th className="th w-10"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.items.map((i, idx) => (
                                        <tr key={idx}>
                                            <td className="td">
                                                <div className="font-medium text-slate-800">{i.name}</div>
                                                <div className="text-xs text-slate-500">{i.sku} · {qty(i.stock)} in stock</div>
                                                {pharmacy && (
                                                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                                                        <input className="input !py-1 text-xs" placeholder="Batch no." value={i.batch_no} onChange={(e) => update(idx, 'batch_no', e.target.value)} />
                                                        <input className="input !py-1 text-xs" type="date" title="Manufacturing date" value={i.mfg_date} onChange={(e) => update(idx, 'mfg_date', e.target.value)} />
                                                        <input className="input !py-1 text-xs" type="date" title="Expiry date" value={i.exp_date} onChange={(e) => update(idx, 'exp_date', e.target.value)} />
                                                        <span className="col-span-3 text-[10px] text-slate-400">Batch · MFG date · EXP date</span>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="td"><input className="input" type="number" step="0.01" min="0" value={i.quantity} onChange={(e) => update(idx, 'quantity', e.target.value)} /></td>
                                            <td className="td"><input className="input" type="number" step="0.01" min="0" value={i.unit_cost} onChange={(e) => update(idx, 'unit_cost', e.target.value)} /></td>
                                            <td className="td text-right font-semibold">{fmt(i.quantity * i.unit_cost)}</td>
                                            <td className="td"><button type="button" onClick={() => remove(idx)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        ) : (
                            <Empty title="No items yet" text="Search or scan products above to add them to this order." />
                        )}
                    </Card>
                    <Card title="Notes">
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} placeholder="Delivery instructions, invoice number from supplier..." />
                    </Card>
                </div>

                <div className="space-y-6">
                    <Card title="Order">
                        <div className="space-y-4">
                            <Select label="Supplier" value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)} error={errors.supplier_id} placeholder="Select supplier" options={suppliers.map((s) => ({ value: s.id, label: s.company ? `${s.company} (${s.name})` : s.name }))} />
                            <Input label="Date" type="date" value={data.purchase_date} onChange={(e) => setData('purchase_date', e.target.value)} error={errors.purchase_date} />
                            <Select
                                label="Status"
                                value={data.status}
                                onChange={(e) => setData('status', e.target.value)}
                                options={[{ value: 'received', label: 'Received, add to stock now' }, { value: 'ordered', label: 'Ordered, receive later' }]}
                            />
                        </div>
                    </Card>
                    <Card title="Totals & payment">
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span className="font-semibold">{fmt(subtotal)}</span></div>
                            <div className="grid grid-cols-2 gap-3">
                                <Input label="Discount" type="number" step="0.01" value={data.discount} onChange={(e) => setData('discount', e.target.value)} />
                                <Input label="Shipping" type="number" step="0.01" value={data.shipping} onChange={(e) => setData('shipping', e.target.value)} />
                            </div>
                            <div className="flex justify-between border-t border-slate-100 pt-3 text-lg font-bold"><span>Total</span><span>{fmt(total)}</span></div>
                            <div className="grid grid-cols-2 gap-3">
                                <Input label="Amount paid" type="number" step="0.01" value={data.paid_amount} onChange={(e) => setData('paid_amount', e.target.value)} />
                                <Select label="Method" value={data.payment_method} onChange={(e) => setData('payment_method', e.target.value)} options={pharmacy
                                    ? [{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'mobile', label: 'JazzCash / Easypaisa' }, { value: 'check', label: 'Cheque' }]
                                    : [{ value: 'bank', label: 'Bank / ACH' }, { value: 'check', label: 'Check' }, { value: 'card', label: 'Card' }, { value: 'cash', label: 'Cash' }]} />
                            </div>
                            <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setData('paid_amount', total.toFixed(2))}>Mark as fully paid</button>
                        </div>
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={!data.items.length}>Save purchase</Button>
                </div>
            </form>
        </AppLayout>
    );
}

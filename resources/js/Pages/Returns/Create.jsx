import { useForm } from '@inertiajs/react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Input, PageHeader, Select, Table } from '@/Components/ui';
import { qty, useCurrency } from '@/lib/format';

export default function ReturnCreate({ sale }) {
    const fmt = useCurrency();
    const { data, setData, post, processing, errors } = useForm({
        items: sale.items.map((i) => ({ sale_item_id: i.id, quantity: 0 })),
        refund_method: sale.payment_method === 'cash' ? 'cash' : 'card',
        reason: '',
    });
    const setQty = (idx, v) => setData('items', data.items.map((x, k) => (k === idx ? { ...x, quantity: v } : x)));
    const total = sale.items.reduce((a, i, idx) => a + Number(data.items[idx].quantity || 0) * i.unit_price * (1 + i.tax_rate / 100), 0);

    return (
        <AppLayout title={`Return for ${sale.invoice_no}`}>
            <PageHeader title={`Return items from ${sale.invoice_no}`} subtitle={sale.customer?.name ?? 'Walk-in customer'} back={route('sales.show', sale.id)} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    post(route('returns.store', sale.id));
                }}
                className="grid gap-6 lg:grid-cols-3"
            >
                <Card title="Items" padded={false} className="lg:col-span-2">
                    <Table>
                        <thead className="bg-slate-50/70"><tr><th className="th">Product</th><th className="th text-right">Sold</th><th className="th text-right">Returned</th><th className="th w-32">Return qty</th><th className="th text-right">Refund</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {sale.items.map((i, idx) => {
                                const max = i.quantity - i.returned_quantity;
                                return (
                                    <tr key={i.id}>
                                        <td className="td"><div className="font-medium">{i.product?.name}</div><div className="text-xs text-slate-500">{fmt(i.unit_price)} each</div></td>
                                        <td className="td text-right">{qty(i.quantity)}</td>
                                        <td className="td text-right text-slate-500">{qty(i.returned_quantity)}</td>
                                        <td className="td">
                                            <input className="input" type="number" min="0" max={max} step="1" disabled={max <= 0} value={data.items[idx].quantity} onChange={(e) => setQty(idx, Math.min(max, Math.max(0, Number(e.target.value))))} />
                                        </td>
                                        <td className="td text-right font-semibold">{fmt(data.items[idx].quantity * i.unit_price * (1 + i.tax_rate / 100))}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                    {errors.items && <p className="px-5 py-3 text-sm text-rose-600">{errors.items}</p>}
                </Card>
                <div className="space-y-6">
                    <Card title="Refund">
                        <div className="space-y-4">
                            <Select label="Refund method" value={data.refund_method} onChange={(e) => setData('refund_method', e.target.value)} options={[{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Back to card' }, { value: 'bank', label: 'Bank transfer' }, { value: 'store_credit', label: 'Store credit' }]} />
                            <Input label="Reason" value={data.reason} onChange={(e) => setData('reason', e.target.value)} placeholder="Damaged, wrong item, changed mind..." />
                            <div className="flex justify-between border-t border-slate-100 pt-3 text-lg font-bold"><span>Refund total</span><span>{fmt(total)}</span></div>
                            <p className="text-xs text-slate-500">Returned items go back into stock at {sale.branch?.name ?? 'the original branch'}.</p>
                        </div>
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={total <= 0}>Process return</Button>
                </div>
            </form>
        </AppLayout>
    );
}

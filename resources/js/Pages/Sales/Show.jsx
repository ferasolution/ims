import { router, usePage } from '@inertiajs/react';
import { MessageCircle, Printer, Receipt as ReceiptIcon, Undo2, Wallet } from 'lucide-react';
import { saleMessage, waLink } from '@/lib/whatsapp';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import PaymentModal from '@/Components/PaymentModal';
import { Button, Card, PageHeader, StatusBadge, Table } from '@/Components/ui';
import { date, dateTime, label, qty, useCurrency, usePermissions } from '@/lib/format';

export default function SaleShow({ sale }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const [pay, setPay] = useState(false);
    const pharmacy = tenant?.business_type === 'pharmacy';
    const due = Math.max(0, Math.round((sale.grand_total - sale.paid_amount) * 100) / 100);
    const returnable = sale.items.some((i) => i.quantity - i.returned_quantity > 0);

    return (
        <AppLayout title={sale.invoice_no}>
            <div className="no-print">
                <PageHeader
                    title={`${sale.channel === 'pos' ? 'Sale' : 'Invoice'} ${sale.invoice_no}`}
                    back={route('sales.index')}
                    actions={
                        <>
                            {tenant.whatsapp_connected && sale.customer?.phone ? (
                                <Button variant="success" icon={MessageCircle} onClick={() => router.post(route('whatsapp.sale', sale.id), {}, { preserveScroll: true })}>Send on WhatsApp</Button>
                            ) : pharmacy && (
                                <a href={waLink(sale.customer?.phone, saleMessage(sale, tenant), tenant.settings?.whatsapp_country_code ?? '92')} target="_blank" rel="noreferrer">
                                    <Button variant="success" icon={MessageCircle}>WhatsApp</Button>
                                </a>
                            )}
                            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print invoice</Button>
                            <Button variant="secondary" icon={ReceiptIcon} href={route('sales.receipt', sale.id)}>Receipt</Button>
                            {can('sales.edit') && due > 0 && <Button variant="secondary" icon={Wallet} onClick={() => setPay(true)}>Record payment</Button>}
                            {can('returns.create') && returnable && <Button variant="secondary" icon={Undo2} href={route('returns.create', sale.id)}>Return items</Button>}
                        </>
                    }
                />
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="print-area lg:col-span-2">
                    <div className="flex flex-wrap items-start justify-between gap-6">
                        <div className="flex items-start gap-3">
                            {tenant.logo && <img src={tenant.logo} className="h-20 w-20 object-contain" alt="" />}
                            <div>
                                <div className="text-xl font-bold text-slate-900">{tenant.name}</div>
                                {tenant.settings?.tagline && <div className="text-sm text-slate-600 italic">{tenant.settings.tagline}</div>}
                                <div className="text-sm text-slate-600">{sale.branch?.name}</div>
                                <div className="text-sm text-slate-500">{sale.branch?.address}</div>
                                <div className="text-sm text-slate-500">{sale.branch?.phone}</div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Invoice</div>
                            <div className="text-lg font-bold">{sale.invoice_no}</div>
                            <div className="text-sm text-slate-600">{dateTime(sale.sale_date)}</div>
                            {sale.due_date && <div className="text-sm text-slate-600">Due {date(sale.due_date)}</div>}
                            <div className="mt-1 flex justify-end gap-1"><StatusBadge status={sale.payment_status} />{sale.status !== 'completed' && <StatusBadge status={sale.status} />}</div>
                        </div>
                    </div>
                    <div className="mt-6 rounded-lg bg-slate-50 p-4 text-sm">
                        <div className="text-xs font-semibold text-slate-500 uppercase">Bill to</div>
                        {sale.customer ? (
                            <>
                                <div className="mt-1 font-semibold text-slate-800">{sale.customer.company || sale.customer.name}</div>
                                {sale.customer.company && <div className="text-slate-600">{sale.customer.name}</div>}
                                <div className="text-slate-600">{[sale.customer.email, sale.customer.phone].filter(Boolean).join(' · ')}</div>
                                <div className="text-slate-600">{sale.customer.address}</div>
                            </>
                        ) : (
                            <div className="mt-1 font-semibold text-slate-800">Walk-in customer</div>
                        )}
                    </div>
                    <Table className="-mx-5 mt-6">
                        <thead className="bg-slate-50/70"><tr><th className="th">Item</th><th className="th text-right">Qty</th><th className="th text-right">Price</th><th className="th text-right">Disc</th><th className="th text-right">Tax</th><th className="th text-right">Amount</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {sale.items.map((i) => (
                                <tr key={i.id}>
                                    <td className="td">
                                        <div className="font-medium">{i.product?.name}{i.product?.potency ? ` ${i.product.potency}` : ''}{i.sale_mode === 'loose' && <span className="ml-1 rounded bg-sky-50 px-1 text-xs font-semibold text-sky-700">Loose</span>}</div>
                                        {i.batch_info?.length > 0 && <div className="text-[11px] text-slate-400">Batch {i.batch_info.map((b) => b.batch_no).join(', ')}</div>}
                                        <div className="text-xs text-slate-500">{i.product?.sku}{i.returned_quantity > 0 && <span className="ml-2 font-semibold text-amber-600">{qty(i.returned_quantity)} returned</span>}</div>
                                    </td>
                                    <td className="td text-right">{i.sale_mode === 'loose' ? `${qty(i.loose_qty)} ${i.loose_unit ?? ''}` : qty(i.quantity)}</td>
                                    <td className="td text-right">{fmt(i.unit_price)}{i.sale_mode === 'loose' ? `/${i.loose_unit ?? ''}` : ''}</td>
                                    <td className="td text-right text-emerald-700">{Number(i.discount_percent) > 0 ? <>{Number(i.discount_percent)}%<div className="text-[11px]">-{fmt(i.discount_amount)}</div></> : '-'}</td>
                                    <td className="td text-right text-slate-500">{fmt(i.tax_amount)}</td>
                                    <td className="td text-right font-semibold">{fmt(i.subtotal)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                    <div className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
                        <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span>{fmt(sale.subtotal)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-600">Sales tax</span><span>{fmt(sale.tax_total)}</span></div>
                        {sale.discount > 0 && <div className="flex justify-between"><span className="text-slate-600">Discount</span><span>-{fmt(sale.discount)}</span></div>}
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><span>Total</span><span>{fmt(sale.grand_total)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-600">Paid</span><span>{fmt(sale.paid_amount)}</span></div>
                        {due > 0 && <div className="flex justify-between font-semibold text-rose-600"><span>Balance due</span><span>{fmt(due)}</span></div>}
                        {pharmacy && <div className="flex justify-between border-t border-slate-200 pt-2 font-bold"><span>Customer net balance</span><span>{sale.customer && Number(sale.customer_balance) > 0.009 ? fmt(sale.customer_balance) : 'NIL'}</span></div>}
                    </div>
                    {sale.notes && <p className="mt-6 text-sm text-slate-600"><strong>Notes:</strong> {sale.notes}</p>}
                    <p className="mt-8 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">{tenant.settings.receipt_footer}</p>
                </Card>
                <div className="no-print space-y-6">
                    <Card title="Details">
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between"><dt className="text-slate-500">Channel</dt><dd><StatusBadge status={sale.channel} /></dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Cashier</dt><dd>{sale.user?.name}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Method</dt><dd>{label(sale.payment_method)}</dd></div>
                            {sale.change_amount > 0 && <div className="flex justify-between"><dt className="text-slate-500">Change given</dt><dd>{fmt(sale.change_amount)}</dd></div>}
                            <div className="flex justify-between"><dt className="text-slate-500">Gross profit</dt><dd className="font-semibold text-emerald-600">{fmt(sale.subtotal - sale.discount - sale.cost_total)}</dd></div>
                        </dl>
                    </Card>
                    <Card title="Payments" padded={false}>
                        {sale.payments.length ? (
                            <ul className="divide-y divide-slate-100">
                                {sale.payments.map((p) => (
                                    <li key={p.id} className="flex justify-between px-5 py-3 text-sm">
                                        <div><div className="font-medium">{date(p.paid_on)}</div><div className="text-xs text-slate-500">{label(p.method)} {p.note && `· ${p.note}`}</div></div>
                                        <div className="font-semibold">{fmt(p.amount)}</div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="px-5 py-4 text-sm text-slate-500">No payments yet.</p>
                        )}
                    </Card>
                    {sale.returns.length > 0 && (
                        <Card title="Returns" padded={false}>
                            <ul className="divide-y divide-slate-100">
                                {sale.returns.map((r) => (
                                    <li key={r.id} className="px-5 py-3 text-sm">
                                        <div className="flex justify-between"><span className="font-medium">{r.reference}</span><span className="font-semibold text-rose-600">-{fmt(r.total)}</span></div>
                                        <div className="text-xs text-slate-500">{date(r.return_date)} · {label(r.refund_method)} · {r.items.map((i) => `${qty(i.quantity)} x ${i.product?.name}`).join(', ')}</div>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </div>
            </div>
            {pay && (
                <PaymentModal
                    open={pay}
                    onClose={() => setPay(false)}
                    due={due}
                    action={route('sales.payments', sale.id)}
                    methods={[{ value: 'bank', label: 'Bank / ACH' }, { value: 'card', label: 'Card' }, { value: 'cash', label: 'Cash' }, { value: 'check', label: 'Check' }, { value: 'mobile', label: 'Mobile' }]}
                />
            )}
        </AppLayout>
    );
}

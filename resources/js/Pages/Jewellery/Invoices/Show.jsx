import { Link, usePage } from '@inertiajs/react';
import { Printer, Receipt as ReceiptIcon, Wallet } from 'lucide-react';
import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import AppLayout from '@/Layouts/AppLayout';
import PaymentModal from '@/Components/PaymentModal';
import { Badge, Button, Card, PageHeader, StatusBadge } from '@/Components/ui';
import { dateTime, grams, label, useCurrency, usePermissions } from '@/lib/format';

const METHOD_LABEL = { fine: 'Fine gold x 24K rate', karat: 'Alloy weight x karat rate', metals: 'Gold and silver valued separately' };

export default function JwInvoiceShow({ invoice, customerBalance, showCost }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant } = usePage().props;
    const [pay, setPay] = useState(false);
    const r = invoice.rate_snapshot;
    const received = invoice.payments.filter((p) => Number(p.amount) > 0);
    const paidOut = invoice.payments.filter((p) => Number(p.amount) < 0);
    const profit = Number(invoice.grand_total) - Number(invoice.cost_total);

    return (
        <AppLayout title={invoice.invoice_no}>
            <div className="no-print">
                <PageHeader
                    title={`Invoice ${invoice.invoice_no}`}
                    back={route('jw.invoices.index')}
                    actions={
                        <>
                            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print A4</Button>
                            <Button variant="secondary" icon={ReceiptIcon} href={route('jw.invoices.receipt', invoice.id)}>Thermal receipt</Button>
                            {can('sales.edit') && Number(invoice.balance) > 0 && <Button icon={Wallet} onClick={() => setPay(true)}>Receive payment</Button>}
                        </>
                    }
                />
            </div>

            <div className="grid gap-6 xl:grid-cols-4">
                <div className="print-area card p-8 xl:col-span-3">
                    <div className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-amber-500 pb-5">
                        <div className="flex items-start gap-3">
                            {tenant.logo && <img src={tenant.logo} className="h-14 w-14 object-contain" alt="" />}
                            <div>
                                <div className="text-2xl font-bold text-slate-900">{tenant.name}</div>
                                <div className="text-sm text-slate-600">{invoice.branch?.name} · {invoice.branch?.address}</div>
                                <div className="text-sm text-slate-600">{invoice.branch?.phone}</div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Sales invoice</div>
                            <div className="text-xl font-bold">{invoice.invoice_no}</div>
                            <div className="text-sm text-slate-600">{dateTime(invoice.invoice_date)}</div>
                            <div className="mt-1"><StatusBadge status={invoice.payment_status} /></div>
                        </div>
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-50 p-4 text-sm">
                            <div className="text-xs font-semibold text-slate-500 uppercase">Customer</div>
                            {invoice.customer ? (
                                <>
                                    <div className="mt-1 font-semibold text-slate-800">{invoice.customer.name}</div>
                                    <div className="text-slate-600">{invoice.customer.phone}</div>
                                    <div className="text-slate-600">{invoice.customer.address}</div>
                                </>
                            ) : (
                                <div className="mt-1 font-semibold">Walk-in customer</div>
                            )}
                        </div>
                        <div className="rounded-lg bg-amber-50 p-4 text-sm">
                            <div className="text-xs font-semibold text-amber-800 uppercase">Gold rate used {r.manual && <Badge color="purple">Manual</Badge>}</div>
                            <div className="mt-1 grid grid-cols-2 gap-x-4 text-slate-700">
                                {['24K', '22K', '21K', '18K'].map((k) => <div key={k}>{k}: <strong>{fmt(r.tola?.[k]?.sell)}</strong>/tola</div>)}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">{METHOD_LABEL[invoice.pricing_method]} · rate of {dateTime(r.effective_at)}</div>
                        </div>
                    </div>

                    <div className="mt-6 overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase">
                                    <th className="py-2 pr-2">Item</th><th className="py-2 pr-2 text-right">Gross</th><th className="py-2 pr-2 text-right">Net / fine</th><th className="py-2 pr-2 text-right">Rate / g</th>
                                    <th className="py-2 pr-2 text-right">Gold value</th><th className="py-2 pr-2 text-right">Making</th><th className="py-2 pr-2 text-right">Wastage</th><th className="py-2 pr-2 text-right">Stones</th><th className="py-2 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {invoice.items.map((i) => (
                                    <tr key={i.id} className="align-top">
                                        <td className="py-2.5 pr-2">
                                            <div className="flex items-start gap-2">
                                                {i.item?.photo_urls?.[0] && <img src={i.item.photo_urls[0]} className="h-10 w-10 rounded object-cover" alt="" />}
                                                <div>
                                                    <div className="font-medium">{i.name}</div>
                                                    <div className="text-xs text-slate-500">{i.item_code} · {i.karat} ({Number(i.purity).toFixed(2)}%)</div>
                                                    {i.price_overridden && <div className="text-xs text-violet-600">Price set manually: {i.override_reason}</div>}
                                                    {Number(i.discount) > 0 && <div className="text-xs text-rose-600">Discount {fmt(i.discount)} {i.override_reason ? `(${i.override_reason})` : ''}</div>}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-2.5 pr-2 text-right">{grams(i.gross_weight)}</td>
                                        <td className="py-2.5 pr-2 text-right">{grams(i.net_metal_weight)}<div className="text-xs text-slate-500">{grams(i.fine_gold_weight)} fine</div></td>
                                        <td className="py-2.5 pr-2 text-right">{fmt(i.rate_per_gram)}</td>
                                        <td className="py-2.5 pr-2 text-right">{fmt(i.metal_value)}</td>
                                        <td className="py-2.5 pr-2 text-right">{fmt(i.making_charge)}</td>
                                        <td className="py-2.5 pr-2 text-right">{fmt(i.wastage_charge)}</td>
                                        <td className="py-2.5 pr-2 text-right">{fmt(Number(i.stone_charges) + Number(i.other_charges))}</td>
                                        <td className="py-2.5 text-right font-semibold">{fmt(i.line_total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {invoice.old_gold.length > 0 && (
                        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                            <div className="mb-2 text-xs font-semibold text-amber-800 uppercase">Old gold received in exchange</div>
                            {invoice.old_gold.map((o) => (
                                <div key={o.id} className="flex justify-between text-sm">
                                    <span>{o.reference} · {o.description}: {grams(o.gross_weight)} gross, {grams(o.net_weight)} net, {Number(o.tested_purity).toFixed(2)}% = {grams(o.fine_gold_weight)} fine @ {fmt(o.buy_rate_per_gram)}/g{Number(o.deduction_amount) > 0 ? `, less ${fmt(o.deduction_amount)}` : ''}</span>
                                    <span className="font-semibold">-{fmt(o.final_amount)}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
                        <div className="flex items-end gap-4">
                            <QRCodeSVG value={`${invoice.invoice_no}|${invoice.grand_total}`} size={80} />
                            <div className="max-w-sm text-xs text-slate-500">{tenant.settings.invoice_terms}</div>
                        </div>
                        <div className="w-full max-w-xs space-y-1.5 text-sm">
                            <div className="flex justify-between"><span className="text-slate-600">Items total</span><span>{fmt(invoice.items_total)}</span></div>
                            {Number(invoice.discount) > 0 && <div className="flex justify-between"><span className="text-slate-600">Discount</span><span>-{fmt(invoice.discount)}</span></div>}
                            {Number(invoice.tax_total) > 0 && <div className="flex justify-between"><span className="text-slate-600">Tax (incl.)</span><span>{fmt(invoice.tax_total)}</span></div>}
                            <div className="flex justify-between font-semibold"><span>Invoice total</span><span>{fmt(invoice.grand_total)}</span></div>
                            {Number(invoice.old_gold_credit) > 0 && <div className="flex justify-between text-amber-700"><span>Less old gold / credit</span><span>-{fmt(invoice.old_gold_credit)}</span></div>}
                            <div className="flex justify-between border-t border-slate-200 pt-1.5 text-lg font-bold"><span>Payable</span><span>{fmt(invoice.payable)}</span></div>
                            {received.map((p) => <div key={p.id} className="flex justify-between text-slate-600"><span>Paid ({label(p.method)})</span><span>{fmt(p.amount)}</span></div>)}
                            {paidOut.map((p) => <div key={p.id} className="flex justify-between text-slate-600"><span>{p.note}</span><span>{fmt(p.amount)}</span></div>)}
                            {Number(invoice.balance) > 0 && <div className="flex justify-between font-bold text-rose-600"><span>Balance due</span><span>{fmt(invoice.balance)}</span></div>}
                        </div>
                    </div>
                    <div className="mt-10 hidden grid-cols-2 gap-16 text-sm print:grid">
                        <div className="border-t border-slate-400 pt-2">Customer signature</div>
                        <div className="border-t border-slate-400 pt-2 text-right">For {tenant.name}</div>
                    </div>
                    <p className="mt-6 text-center text-xs text-slate-500">{tenant.settings.receipt_footer}</p>
                </div>

                <div className="no-print space-y-6">
                    <Card title="Summary">
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between"><dt className="text-slate-500">Sold by</dt><dd>{invoice.user?.name}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Pricing</dt><dd>{invoice.pricing_method}</dd></div>
                            {showCost && <div className="flex justify-between"><dt className="text-slate-500">Est. gross margin</dt><dd className={profit >= 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>{fmt(profit)}</dd></div>}
                            {customerBalance !== null && (
                                <div className="flex justify-between"><dt className="text-slate-500">Customer balance</dt><dd className="font-semibold">{Number(customerBalance) < 0 ? `${fmt(-customerBalance)} credit` : fmt(customerBalance)}</dd></div>
                            )}
                        </dl>
                        {invoice.customer_id && <Link href={route('jw.ledger.show', invoice.customer_id)} className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:underline">Open customer ledger</Link>}
                    </Card>
                    {invoice.notes && <Card title="Notes"><p className="text-sm text-slate-600">{invoice.notes}</p></Card>}
                </div>
            </div>
            {pay && <PaymentModal open={pay} onClose={() => setPay(false)} due={Number(invoice.balance)} action={route('jw.invoices.payments', invoice.id)} methods={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank transfer' }, { value: 'card', label: 'Card' }, { value: 'mobile', label: 'JazzCash / Easypaisa' }, { value: 'cheque', label: 'Cheque' }]} />}
        </AppLayout>
    );
}

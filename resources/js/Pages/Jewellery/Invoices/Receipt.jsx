import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { printReceipt } from '@/Components/Receipt';
import { Button } from '@/Components/ui';
import { dateTime, grams, label, money } from '@/lib/format';

export default function JwReceipt({ invoice }) {
    const { tenant } = usePage().props;
    const m = (v) => money(v, tenant.settings.currency_symbol, Number(tenant.settings.currency_decimals ?? 0));
    const r = invoice.rate_snapshot;
    return (
        <div className="min-h-screen bg-slate-100 py-8">
            <Head title={`Receipt ${invoice.invoice_no}`} />
            <div className="no-print mx-auto mb-4 flex w-[300px] justify-between">
                <Link href={route('jw.invoices.show', invoice.id)} className="flex items-center gap-1 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" /> Back</Link>
                <Button size="sm" icon={Printer} onClick={printReceipt}>Print</Button>
            </div>
            <div className="receipt mx-auto w-[300px] bg-white p-4 font-mono text-[11px] leading-snug text-slate-900 shadow-lg">
                <div className="text-center">
                    <div className="text-[15px] font-bold">{tenant.name}</div>
                    <div>{invoice.branch?.name}</div>
                    <div>{invoice.branch?.address}</div>
                    <div>{invoice.branch?.phone}</div>
                </div>
                <div className="my-2 border-t border-dashed border-slate-400" />
                <div className="flex justify-between"><span>Invoice</span><b>{invoice.invoice_no}</b></div>
                <div className="flex justify-between"><span>Date</span><span>{dateTime(invoice.invoice_date)}</span></div>
                <div className="flex justify-between"><span>Customer</span><span>{invoice.customer?.name ?? 'Walk-in'}</span></div>
                <div className="flex justify-between"><span>24K rate/tola</span><span>{m(r.tola?.['24K']?.sell)}</span></div>
                <div className="my-2 border-t border-dashed border-slate-400" />
                {invoice.items.map((i) => (
                    <div key={i.id} className="mb-1.5">
                        <div className="font-bold">{i.item_code} {i.name}</div>
                        <div className="pl-2">{i.karat} G {grams(i.gross_weight)} N {grams(i.net_metal_weight)}</div>
                        <div className="flex justify-between pl-2"><span>Gold {grams(i.gold_weight)} x {m(i.rate_per_gram)}</span><span>{m(i.metal_value)}</span></div>
                        {Number(i.making_charge) > 0 && <div className="flex justify-between pl-2"><span>Making</span><span>{m(i.making_charge)}</span></div>}
                        {Number(i.wastage_charge) > 0 && <div className="flex justify-between pl-2"><span>Wastage</span><span>{m(i.wastage_charge)}</span></div>}
                        {Number(i.stone_charges) > 0 && <div className="flex justify-between pl-2"><span>Stones</span><span>{m(i.stone_charges)}</span></div>}
                        {Number(i.discount) > 0 && <div className="flex justify-between pl-2"><span>Discount</span><span>-{m(i.discount)}</span></div>}
                        <div className="flex justify-between pl-2 font-bold"><span>Amount</span><span>{m(i.line_total)}</span></div>
                    </div>
                ))}
                <div className="my-2 border-t border-dashed border-slate-400" />
                <div className="flex justify-between"><span>Total</span><span>{m(invoice.grand_total)}</span></div>
                {invoice.old_gold.map((o) => <div key={o.id} className="flex justify-between"><span>Old gold {grams(o.fine_gold_weight)} fine</span><span>-{m(o.final_amount)}</span></div>)}
                <div className="flex justify-between text-[14px] font-bold"><span>PAYABLE</span><span>{m(invoice.payable)}</span></div>
                {invoice.payments.map((p) => <div key={p.id} className="flex justify-between"><span>{Number(p.amount) < 0 ? p.note : label(p.method)}</span><span>{m(p.amount)}</span></div>)}
                {Number(invoice.balance) > 0 && <div className="flex justify-between font-bold"><span>Balance due</span><span>{m(invoice.balance)}</span></div>}
                <div className="my-2 border-t border-dashed border-slate-400" />
                <div className="text-center text-[10px]">{tenant.settings.invoice_terms}</div>
                <div className="mt-1 text-center">{tenant.settings.receipt_footer}</div>
            </div>
        </div>
    );
}

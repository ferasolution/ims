import { Link, usePage } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, PageHeader } from '@/Components/ui';
import { dateTime, grams, label, useCurrency } from '@/lib/format';

export default function OldGoldShow({ og }) {
    const fmt = useCurrency();
    const { tenant } = usePage().props;
    return (
        <AppLayout title={og.reference}>
            <div className="no-print"><PageHeader title={`Old gold ${og.reference}`} back={route('jw.oldgold.index')} actions={<Button icon={Printer} onClick={() => window.print()}>Print receipt</Button>} /></div>
            <div className="print-area card mx-auto max-w-2xl p-8">
                <div className="flex justify-between border-b-2 border-amber-500 pb-4">
                    <div><div className="text-xl font-bold">{tenant.name}</div><div className="text-sm text-slate-600">{og.branch?.name} · {og.branch?.address}</div></div>
                    <div className="text-right"><div className="text-xs font-semibold text-slate-500 uppercase">{og.type === 'exchange' ? 'Exchange receipt' : 'Old gold purchase receipt'}</div><div className="text-lg font-bold">{og.reference}</div><div className="text-sm text-slate-600">{dateTime(og.received_at)}</div></div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
                    <div><div className="text-xs font-semibold text-slate-500 uppercase">Customer</div><div className="font-semibold">{og.customer?.name ?? 'Walk-in'}</div><div className="text-slate-600">{og.customer?.phone}</div></div>
                    <div className="text-right">{og.invoice && <div>Against invoice <Link href={route('jw.invoices.show', og.jw_invoice_id)} className="font-semibold text-brand-600">{og.invoice.invoice_no}</Link></div>}<div>Received by {og.user?.name}</div></div>
                </div>
                {og.photo_url && <img src={og.photo_url} className="mt-4 h-40 rounded-lg object-cover" alt="" />}
                <table className="mt-5 min-w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                        {[
                            ['Description', og.description],
                            ['Gross weight', grams(og.gross_weight)],
                            ['Stone / non-gold deduction', grams(og.stone_deduction)],
                            ['Net weight', grams(og.net_weight)],
                            ['Karat / tested purity', `${og.karat ?? '-'} · ${Number(og.tested_purity).toFixed(2)}%`],
                            ['Fine gold content', grams(og.fine_gold_weight)],
                            ['Buying rate (24K per gram)', fmt(og.buy_rate_per_gram)],
                            ['Value', fmt(og.value)],
                            [`Deduction (${Number(og.deduction_percent)}%)`, `-${fmt(og.deduction_amount)}`],
                        ].map(([k, v]) => <tr key={k}><td className="py-2 text-slate-500">{k}</td><td className="py-2 text-right font-medium">{v}</td></tr>)}
                        <tr className="text-lg font-bold"><td className="py-3">Amount {og.type === 'exchange' ? 'credited on invoice' : og.settlement === 'cash' ? 'paid in cash' : 'kept as credit'}</td><td className="py-3 text-right text-amber-700">{fmt(og.final_amount)}</td></tr>
                    </tbody>
                </table>
                <div className="mt-2"><Badge color="yellow">{label(og.settlement)}</Badge></div>
                <div className="mt-12 grid grid-cols-2 gap-12 text-sm"><div className="border-t border-slate-400 pt-2">Customer signature</div><div className="border-t border-slate-400 pt-2 text-right">For {tenant.name}</div></div>
            </div>
        </AppLayout>
    );
}

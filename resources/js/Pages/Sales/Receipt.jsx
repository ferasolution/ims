import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import Receipt, { printReceipt } from '@/Components/Receipt';
import { Button } from '@/Components/ui';

export default function ReceiptPage({ sale }) {
    const { tenant } = usePage().props;
    return (
        <div className="min-h-screen bg-slate-100 py-8">
            <Head title={`Receipt ${sale.invoice_no}`} />
            <div className="no-print mx-auto mb-4 flex w-[300px] justify-between">
                <Link href={route('sales.show', sale.id)} className="flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back</Link>
                <Button size="sm" icon={Printer} onClick={printReceipt}>Print</Button>
            </div>
            <div className="mx-auto w-[300px] shadow-lg"><Receipt sale={sale} tenant={tenant} /></div>
        </div>
    );
}

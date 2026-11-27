import { ArrowRight, Printer } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, PageHeader, StatusBadge, Table } from '@/Components/ui';
import { date, qty } from '@/lib/format';

export default function TransferShow({ transfer }) {
    return (
        <AppLayout title={transfer.reference}>
            <div className="no-print">
                <PageHeader title={`Transfer ${transfer.reference}`} back={route('transfers.index')} actions={<Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print delivery note</Button>} />
            </div>
            <Card className="print-area">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 text-lg font-semibold">
                        <div><div className="text-xs font-semibold text-slate-500 uppercase">From</div>{transfer.from_branch?.name}</div>
                        <ArrowRight className="h-5 w-5 text-slate-400" />
                        <div><div className="text-xs font-semibold text-slate-500 uppercase">To</div>{transfer.to_branch?.name}</div>
                    </div>
                    <div className="text-right text-sm">
                        <div className="font-bold">{transfer.reference}</div>
                        <div className="text-slate-600">{date(transfer.transfer_date)} · by {transfer.user?.name}</div>
                        <StatusBadge status={transfer.status} />
                    </div>
                </div>
                <Table className="-mx-5 mt-6">
                    <thead className="bg-slate-50/70"><tr><th className="th">Product</th><th className="th">SKU</th><th className="th text-right">Quantity</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {transfer.items.map((i) => (
                            <tr key={i.id}><td className="td font-medium">{i.product?.name}</td><td className="td text-slate-500">{i.product?.sku}</td><td className="td text-right font-semibold">{qty(i.quantity)}</td></tr>
                        ))}
                    </tbody>
                </Table>
                {transfer.notes && <p className="mt-4 text-sm text-slate-600"><strong>Notes:</strong> {transfer.notes}</p>}
                <div className="mt-12 hidden grid-cols-2 gap-12 text-sm print:grid">
                    <div className="border-t border-slate-400 pt-2">Sent by</div>
                    <div className="border-t border-slate-400 pt-2">Received by</div>
                </div>
            </Card>
        </AppLayout>
    );
}

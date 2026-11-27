import { Printer } from 'lucide-react';
import { usePage } from '@inertiajs/react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Button, Card, PageHeader, Select } from '@/Components/ui';
import { grams } from '@/lib/format';

export default function JwLabels({ items }) {
    const { tenant } = usePage().props;
    const [kind, setKind] = useState('qr');
    return (
        <AppLayout title="Jewellery tags">
            <div className="no-print">
                <PageHeader title="Jewellery tags" subtitle={`${items.length} tag(s). Select pieces on the stock page to print specific tags.`} back={route('jw.items.index')} actions={<Button icon={Printer} onClick={() => window.print()}>Print tags</Button>} />
                <Card className="mb-6"><Select className="max-w-xs" label="Code type" value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: 'qr', label: 'QR code (small tags)' }, { value: 'barcode', label: 'Barcode (Code 128)' }]} /></Card>
            </div>
            <div className="print-area flex flex-wrap gap-2 rounded-xl bg-white p-4">
                {items.map((i) => (
                    <div key={i.id} className="flex w-[58mm] items-center gap-2 rounded border border-slate-300 p-1.5" style={{ breakInside: 'avoid' }}>
                        {kind === 'qr' ? <QRCodeSVG value={i.barcode || i.item_code} size={56} /> : null}
                        <div className="min-w-0 flex-1 text-[10px] leading-tight">
                            <div className="truncate font-bold">{tenant.name}</div>
                            <div className="font-mono font-semibold">{i.item_code}</div>
                            <div className="truncate">{i.name}</div>
                            <div>{i.karat} · G {grams(i.gross_weight)} · N {grams(i.net_metal_weight)}</div>
                            {kind === 'barcode' && <Barcode value={i.barcode || i.item_code} height={24} width={1} fontSize={8} displayValue={false} />}
                        </div>
                    </div>
                ))}
            </div>
        </AppLayout>
    );
}

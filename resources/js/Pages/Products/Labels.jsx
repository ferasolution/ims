import { Printer } from 'lucide-react';
import { useState } from 'react';
import { usePage } from '@inertiajs/react';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Button, Card, Input, PageHeader, Select } from '@/Components/ui';
import { money } from '@/lib/format';

export default function Labels({ products }) {
    const { tenant } = usePage().props;
    const [copies, setCopies] = useState(1);
    const [size, setSize] = useState('medium');
    const [showPrice, setShowPrice] = useState(true);
    const [showName, setShowName] = useState(true);
    const dims = { small: 'w-[38mm]', medium: 'w-[50mm]', large: 'w-[64mm]' }[size];
    const barH = { small: 30, medium: 40, large: 55 }[size];

    const labels = products.flatMap((p) => Array.from({ length: Math.max(1, Number(copies) || 1) }, (_, i) => ({ ...p, key: `${p.id}-${i}` })));

    return (
        <AppLayout title="Barcode labels">
            <div className="no-print">
                <PageHeader
                    title="Barcode labels"
                    subtitle={`${products.length} product(s). Select products on the Products page to print specific labels.`}
                    back={route('products.index')}
                    actions={<Button icon={Printer} onClick={() => window.print()}>Print labels</Button>}
                />
                <Card className="mb-6">
                    <div className="grid gap-4 sm:grid-cols-4">
                        <Input label="Copies per product" type="number" min="1" max="50" value={copies} onChange={(e) => setCopies(e.target.value)} />
                        <Select label="Label size" value={size} onChange={(e) => setSize(e.target.value)} options={[{ value: 'small', label: 'Small 38mm' }, { value: 'medium', label: 'Medium 50mm' }, { value: 'large', label: 'Large 64mm' }]} />
                        <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Show name</label>
                        <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> Show price</label>
                    </div>
                </Card>
            </div>
            <div className="print-area flex flex-wrap gap-2 rounded-xl bg-white p-4">
                {labels.map((p) => (
                    <div key={p.key} className={`${dims} break-inside-avoid rounded border border-slate-300 p-1.5 text-center`}>
                        {showName && <div className="truncate text-[10px] font-semibold">{p.name}</div>}
                        <Barcode value={p.barcode || p.sku} format={p.barcode_type} height={barH} width={size === 'small' ? 1.1 : 1.4} fontSize={10} className="mx-auto max-w-full" />
                        {showPrice && <div className="text-sm font-bold">{money(p.price, tenant.settings.currency_symbol)}</div>}
                    </div>
                ))}
            </div>
        </AppLayout>
    );
}

import { MessageCircle, ShoppingCart } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Button, Card, Empty, PageHeader, Table } from '@/Components/ui';
import { qty, useCurrency, usePermissions } from '@/lib/format';
import { waLink } from '@/lib/whatsapp';

export default function Reorder({ groups, shop }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const message = (g) => [
        `Assalam o Alaikum,`, `Order from *${shop.name}*:`, '',
        ...g.items.map((i, n) => `${n + 1}. ${i.name}${i.potency ? ` ${i.potency}` : ''} x ${qty(i.suggest)} ${i.unit?.short_name ?? ''}`),
        '', 'Please confirm availability and rates. JazakAllah.',
    ].join('\n');

    return (
        <AppLayout title="Reorder list">
            <PageHeader title="Reorder list" subtitle="Medicines at or below their reorder level, grouped by supplier. Send the order on WhatsApp in one tap." actions={can('purchases.create') && <Button icon={ShoppingCart} href={route('purchases.create')}>New purchase</Button>} />
            {!groups.length && <Card><Empty title="Nothing to reorder" text="All medicines are above their reorder level." /></Card>}
            <div className="space-y-6">
                {groups.map((g, gi) => (
                    <Card key={gi} title={g.supplier ? (g.supplier.company || g.supplier.name) : 'No supplier set'} padded={false}
                        actions={g.supplier?.phone && <a href={waLink(g.supplier.phone, message(g), shop.country)} target="_blank" rel="noreferrer"><Button size="sm" variant="success" icon={MessageCircle}>Order on WhatsApp</Button></a>}>
                        <Table>
                            <thead className="bg-slate-50/70"><tr><th className="th">Medicine</th><th className="th text-right">In stock</th><th className="th text-right">Reorder level</th><th className="th text-right">Suggested order</th><th className="th text-right">Est. cost</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {g.items.map((i) => (
                                    <tr key={i.id}><td className="td font-medium">{i.name} {i.potency}<div className="text-xs text-slate-500">{i.sku}</div></td><td className="td text-right text-rose-600">{qty(i.stock)}</td><td className="td text-right">{qty(i.alert_quantity)}</td><td className="td text-right font-semibold">{qty(i.suggest)} {i.unit?.short_name}</td><td className="td text-right">{fmt(i.suggest * i.cost_price)}</td></tr>
                                ))}
                            </tbody>
                        </Table>
                        <div className="border-t border-slate-100 px-5 py-3 text-right text-sm">Estimated order value: <b>{fmt(g.value)}</b></div>
                    </Card>
                ))}
            </div>
        </AppLayout>
    );
}

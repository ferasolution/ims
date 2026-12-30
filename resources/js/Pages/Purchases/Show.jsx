import { router, usePage } from '@inertiajs/react';
import { PackageCheck, Printer, Undo2, Wallet, XCircle } from 'lucide-react';
import { useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import PaymentModal from '@/Components/PaymentModal';
import { Button, Card, ConfirmDelete, Modal, PageHeader, Select, StatusBadge, Table } from '@/Components/ui';
import { date, label, qty, useCurrency, usePermissions } from '@/lib/format';

export default function PurchaseShow({ purchase, suppliers = [] }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const { tenant, auth } = usePage().props;
    const owner = !!auth?.user?.is_owner && tenant.business_type === 'pharmacy';
    const [pay, setPay] = useState(false);
    const [moveTo, setMoveTo] = useState(null);
    const cancel = () => {
        if (confirm(`Cancel purchase ${purchase.reference}? Its stock comes back out, and its payments and supplier balance are removed.`)) {
            router.post(route('ph.correct.purchase', purchase.id));
        }
    };
    const undoPay = (p) => {
        if (confirm(`Remove payment of ${fmt(p.amount)}?`)) router.delete(route('ph.correct.payment', p.id), { preserveScroll: true });
    };
    const due = Math.max(0, purchase.grand_total - purchase.paid_amount);

    return (
        <AppLayout title={purchase.reference}>
            <div className="no-print">
                <PageHeader
                    title={`Purchase ${purchase.reference}`}
                    back={route('purchases.index')}
                    actions={
                        <>
                            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
                            {can('purchases.edit') && due > 0 && <Button variant="secondary" icon={Wallet} onClick={() => setPay(true)}>Record payment</Button>}
                            {can('purchases.edit') && purchase.status === 'ordered' && (
                                <Button variant="success" icon={PackageCheck} onClick={() => router.post(route('purchases.receive', purchase.id), {}, { preserveScroll: true })}>Receive goods</Button>
                            )}
                            {can('purchases.delete') && purchase.status === 'ordered' && !owner && <ConfirmDelete url={route('purchases.destroy', purchase.id)} />}
                            {owner && <Button variant="secondary" onClick={() => setMoveTo(String(purchase.supplier_id))}>Change supplier</Button>}
                            {owner && <Button variant="danger" icon={XCircle} onClick={cancel}>Cancel purchase</Button>}
                        </>
                    }
                />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="print-area lg:col-span-2">
                    <div className="flex flex-wrap items-start justify-between gap-6">
                        <div>
                            <div className="text-xl font-bold text-slate-900">{tenant.name}</div>
                            <div className="text-sm text-slate-600">{purchase.branch?.name}</div>
                            <div className="text-sm text-slate-500">{purchase.branch?.address}</div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Purchase order</div>
                            <div className="text-lg font-bold">{purchase.reference}</div>
                            <div className="text-sm text-slate-600">{date(purchase.purchase_date)}</div>
                            <div className="mt-1 flex justify-end gap-1"><StatusBadge status={purchase.status} /><StatusBadge status={purchase.payment_status} /></div>
                        </div>
                    </div>
                    <div className="mt-6 rounded-lg bg-slate-50 p-4 text-sm">
                        <div className="text-xs font-semibold text-slate-500 uppercase">Supplier</div>
                        <div className="mt-1 font-semibold text-slate-800">{purchase.supplier?.company || purchase.supplier?.name}</div>
                        {purchase.supplier?.company && <div className="text-slate-600">Attn: {purchase.supplier.name}</div>}
                        <div className="text-slate-600">{[purchase.supplier?.email, purchase.supplier?.phone].filter(Boolean).join(' · ')}</div>
                    </div>
                    <Table className="-mx-5 mt-6">
                        <thead className="bg-slate-50/70"><tr><th className="th">Product</th><th className="th text-right">Qty</th><th className="th text-right">Unit cost</th><th className="th text-right">Subtotal</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                            {purchase.items.map((i) => (
                                <tr key={i.id}>
                                    <td className="td"><div className="font-medium">{i.product?.name}</div><div className="text-xs text-slate-500">{i.product?.sku}</div></td>
                                    <td className="td text-right">{qty(i.quantity)}</td>
                                    <td className="td text-right">{fmt(i.unit_cost)}</td>
                                    <td className="td text-right font-semibold">{fmt(i.subtotal)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                    <div className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
                        <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span>{fmt(purchase.subtotal)}</span></div>
                        {purchase.discount > 0 && <div className="flex justify-between"><span className="text-slate-600">Discount</span><span>-{fmt(purchase.discount)}</span></div>}
                        {purchase.shipping > 0 && <div className="flex justify-between"><span className="text-slate-600">Shipping</span><span>{fmt(purchase.shipping)}</span></div>}
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><span>Total</span><span>{fmt(purchase.grand_total)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-600">Paid</span><span>{fmt(purchase.paid_amount)}</span></div>
                        <div className="flex justify-between font-semibold text-rose-600"><span>Balance due</span><span>{fmt(due)}</span></div>
                    </div>
                    {purchase.notes && <p className="mt-6 text-sm text-slate-600"><strong>Notes:</strong> {purchase.notes}</p>}
                </Card>

                <div className="no-print space-y-6">
                    <Card title="Details">
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between"><dt className="text-slate-500">Created by</dt><dd>{purchase.user?.name}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Received</dt><dd>{purchase.received_at ? date(purchase.received_at) : 'Not yet'}</dd></div>
                        </dl>
                    </Card>
                    <Card title="Payments" padded={false}>
                        {purchase.payments.length ? (
                            <ul className="divide-y divide-slate-100">
                                {purchase.payments.map((p) => (
                                    <li key={p.id} className="flex justify-between px-5 py-3 text-sm">
                                        <div><div className="font-medium">{date(p.paid_on)}</div><div className="text-xs text-slate-500">{label(p.method)} {p.note && `· ${p.note}`}</div></div>
                                        <div className="text-right font-semibold">{fmt(p.amount)}{owner && <button type="button" onClick={() => undoPay(p)} className="ml-2 inline-flex items-center gap-0.5 text-xs text-rose-600 hover:underline"><Undo2 className="h-3 w-3" /> Undo</button>}</div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="px-5 py-4 text-sm text-slate-500">No payments yet.</p>
                        )}
                    </Card>
                </div>
            </div>
            {pay && (
                <PaymentModal
                    open={pay}
                    onClose={() => setPay(false)}
                    due={due}
                    action={route('purchases.payments', purchase.id)}
                    methods={[{ value: 'bank', label: 'Bank / ACH' }, { value: 'check', label: 'Check' }, { value: 'card', label: 'Card' }, { value: 'cash', label: 'Cash' }]}
                />
            )}
            <Modal open={moveTo !== null} onClose={() => setMoveTo(null)} title="Change supplier" size="sm">
                <div className="space-y-4">
                    <p className="text-sm text-slate-600">Booked to the wrong party? Pick the right supplier. The bill and its payments move to that supplier's ledger.</p>
                    <Select label="Supplier" value={moveTo ?? ''} onChange={(e) => setMoveTo(e.target.value)} options={suppliers.map((x) => ({ value: String(x.id), label: x.company || x.name }))} />
                    <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setMoveTo(null)}>Cancel</Button>
                        <Button onClick={() => router.post(route('ph.correct.purchase.supplier', purchase.id), { supplier_id: moveTo }, { preserveScroll: true, onSuccess: () => setMoveTo(null) })}>Save</Button>
                    </div>
                </div>
            </Modal>
        </AppLayout>
    );
}

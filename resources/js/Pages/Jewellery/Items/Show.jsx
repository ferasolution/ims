import { useForm, usePage } from '@inertiajs/react';
import { Pencil, Printer, Gem, AlertTriangle, History } from 'lucide-react';
import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, cx } from '@/Components/ui';
import { STATUS_COLORS } from '@/Pages/Jewellery/Items/Index';
import { dateTime, grams, tmr, useCurrency, usePermissions } from '@/lib/format';

const METHODS = { fine: 'Fine gold x 24K rate', karat: 'Alloy x karat rate', metals: 'Gold + silver separately' };

export default function ItemShow({ item, composition, pricing, defaultMethod, audit, statuses, units }) {
    const fmt = useCurrency();
    const can = usePermissions();
    const [photo, setPhoto] = useState(0);
    const [method, setMethod] = useState(defaultMethod);
    const [statusOpen, setStatusOpen] = useState(false);
    const form = useForm({ status: item.status === 'available' ? 'reserved' : 'available', reason: '' });
    const v = composition.values;
    const p = pricing[method];
    const u = { tola: units.tola, masha: units.masha, ratti: units.ratti };

    const weights = [
        ['Gross weight', item.gross_weight],
        ['Stone weight', item.stone_weight],
        ['Non-metal parts', item.nonmetal_weight],
        ['Net metal weight', v.net_metal_weight],
        ['Gold alloy', v.gold_alloy_weight],
        ['Solder / joints', item.solder_weight],
        ['Silver', item.silver_weight],
        ['Copper', item.copper_weight],
        ['Other metals', item.other_metal_weight],
        ['Fine gold (24K eq.)', v.fine_gold_weight],
    ].filter(([, w], i) => i < 5 || i === 9 || Number(w) > 0);

    return (
        <AppLayout title={item.item_code}>
            <PageHeader
                title={item.name}
                subtitle={`${item.item_code}${item.category ? ` · ${item.category.name}` : ''}${item.design_no ? ` · Design ${item.design_no}` : ''}`}
                back={route('jw.items.index')}
                actions={
                    <>
                        <Button variant="secondary" icon={Printer} href={route('jw.items.labels', { ids: item.id })}>Tag</Button>
                        {can('products.edit') && item.status !== 'sold' && <Button variant="secondary" onClick={() => setStatusOpen(true)}>Change status</Button>}
                        {can('products.edit') && item.status !== 'sold' && <Button icon={Pencil} href={route('jw.items.edit', item.id)}>Edit</Button>}
                    </>
                }
            />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6">
                    <Card padded={false}>
                        <div className="grid h-64 place-items-center overflow-hidden rounded-t-xl bg-gradient-to-br from-amber-50 to-yellow-100">
                            {item.photo_urls?.length ? <img src={item.photo_urls[photo]} className="h-full w-full object-cover" alt="" /> : <Gem className="h-16 w-16 text-amber-300" />}
                        </div>
                        {item.photo_urls?.length > 1 && (
                            <div className="flex gap-2 p-3">
                                {item.photo_urls.map((url, i) => (
                                    <button key={url} onClick={() => setPhoto(i)} className={cx('h-12 w-12 overflow-hidden rounded-lg border-2', i === photo ? 'border-brand-500' : 'border-transparent')}>
                                        <img src={url} className="h-full w-full object-cover" alt="" />
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="flex items-center justify-between gap-3 p-4">
                            <Barcode value={item.barcode || item.item_code} height={40} width={1.3} fontSize={11} />
                            <QRCodeSVG value={item.item_code} size={64} />
                        </div>
                    </Card>
                    <Card title="Details">
                        <dl className="space-y-2 text-sm">
                            {[
                                ['Status', <Badge key="s" color={STATUS_COLORS[item.status]}>{statuses[item.status]}</Badge>],
                                ['Karat (declared)', item.karat],
                                ['Purity declared', `${Number(item.gold_purity).toFixed(2)}%`],
                                ['Purity verified', item.verified_purity ? `${Number(item.verified_purity).toFixed(2)}%` : 'Not tested'],
                                ['Calculated fineness', `${Number(v.calculated_purity).toFixed(2)}% (${v.calculated_karat}K)`],
                                ['Entry date', item.entry_date],
                                ['Supplier', item.supplier?.company || item.supplier?.name || '-'],
                                ['Purchase bill', item.purchase_ref || '-'],
                                ...(item.purchase_cost !== undefined ? [['Purchase cost', fmt(item.purchase_cost)]] : []),
                                ['Added by', item.creator?.name ?? '-'],
                            ].map(([k, val]) => (
                                <div key={k} className="flex justify-between gap-3"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-800">{val}</dd></div>
                            ))}
                        </dl>
                        {item.notes && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{item.notes}</p>}
                    </Card>
                </div>

                <div className="space-y-6 lg:col-span-2">
                    {composition.warnings.length > 0 && composition.warnings.map((w) => (
                        <p key={w} className="flex gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200"><AlertTriangle className="h-4 w-4 shrink-0" />{w}</p>
                    ))}
                    <Card title="Weight & composition">
                        <div className="overflow-hidden rounded-lg border border-slate-200">
                            <table className="min-w-full divide-y divide-slate-100 text-sm">
                                <thead className="bg-slate-50"><tr><th className="th">Component</th><th className="th text-right">Grams</th><th className="th text-right">Tola-Masha-Ratti</th><th className="th text-right">% of metal</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {weights.map(([k, w]) => (
                                        <tr key={k} className={k.startsWith('Fine') || k.startsWith('Net') ? 'bg-amber-50/60 font-semibold' : ''}>
                                            <td className="px-4 py-2">{k}</td>
                                            <td className="px-4 py-2 text-right">{grams(w, 3)}</td>
                                            <td className="px-4 py-2 text-right text-slate-500">{tmr(w, u)}</td>
                                            <td className="px-4 py-2 text-right text-slate-500">{Number(v.net_metal_weight) > 0 && !k.startsWith('Gross') && !k.startsWith('Stone') && !k.startsWith('Non') ? `${((Number(w) / Number(v.net_metal_weight)) * 100).toFixed(2)}%` : ''}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {item.entered_weights?.gross_weight && (
                            <p className="mt-2 text-xs text-slate-500">
                                Originally entered gross: {item.entered_weights.gross_weight.value !== undefined ? `${item.entered_weights.gross_weight.value} ${item.entered_weights.gross_weight.unit}` : Object.entries(item.entered_weights.gross_weight).filter(([, x]) => x).map(([k, x]) => `${x} ${k}`).join(' ')}
                            </p>
                        )}
                    </Card>

                    <Card title="Price at today's rate" actions={<Select value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(METHODS).map(([k, l]) => ({ value: k, label: l }))} />}>
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between"><dt className="text-slate-500">Rate used</dt><dd>{fmt(p.rate_per_gram)} / g on {grams(p.gold_weight)}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Metal value</dt><dd className="font-semibold">{fmt(p.metal_value)}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Making ({p.making_type.replace('_', ' ')} {p.making_value})</dt><dd>{fmt(p.making_charge)}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Wastage ({grams(p.wastage_weight)})</dt><dd>{fmt(p.wastage_charge)}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Stone charges</dt><dd>{fmt(p.stone_charges)}</dd></div>
                            <div className="flex justify-between"><dt className="text-slate-500">Other charges</dt><dd>{fmt(p.other_charges)}</dd></div>
                            {Number(p.tax) > 0 && <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{fmt(p.tax)}</dd></div>}
                            <div className="flex justify-between border-t border-slate-100 pt-2 text-xl font-bold text-amber-700"><dt>Total</dt><dd>{fmt(p.line_total)}</dd></div>
                        </dl>
                    </Card>

                    <Card title={<span className="flex items-center gap-2"><History className="h-4 w-4" /> Audit trail</span>} padded={false}>
                        {audit.length ? (
                            <ul className="divide-y divide-slate-100">
                                {audit.map((a) => (
                                    <li key={a.id} className="px-5 py-3 text-sm">
                                        <div className="flex justify-between gap-3"><span className="font-medium text-slate-800">{a.summary}</span><span className="text-xs whitespace-nowrap text-slate-500">{dateTime(a.created_at)}</span></div>
                                        <div className="text-xs text-slate-500">{a.user?.name ?? 'System'} · {a.action}</div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="px-5 py-4 text-sm text-slate-500">No changes recorded yet.</p>
                        )}
                    </Card>
                </div>
            </div>

            <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title="Change status" size="sm">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); form.post(route('jw.items.status', item.id), { preserveScroll: true, onSuccess: () => setStatusOpen(false) }); }}>
                    <Select label="New status" value={form.data.status} onChange={(e) => form.setData('status', e.target.value)} options={Object.entries(statuses).filter(([k]) => k !== 'sold' && k !== item.status).map(([k, l]) => ({ value: k, label: l }))} />
                    <Input label="Reason (saved in audit trail)" value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} error={form.errors.reason} placeholder="e.g. Advance received, customer collecting Friday" />
                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setStatusOpen(false)}>Cancel</Button><Button type="submit" loading={form.processing}>Save</Button></div>
                </form>
            </Modal>
        </AppLayout>
    );
}

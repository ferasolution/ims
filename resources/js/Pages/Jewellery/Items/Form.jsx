import { useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ImagePlus, X, Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import WeightInput from '@/Components/WeightInput';
import { Button, Card, Input, PageHeader, Select, Textarea } from '@/Components/ui';
import { grams, today, useCurrency } from '@/lib/format';

const W = [
    ['gross_weight', 'Gross weight (total)', 'Everything on the scale'],
    ['stone_weight', 'Stone weight', 'Stones, gems, beads'],
    ['nonmetal_weight', 'Other non-metal parts', 'Thread, lacquer, wax'],
    ['gold_alloy_weight', 'Main gold alloy weight', 'Leave blank to calculate from the parts'],
    ['silver_weight', 'Silver weight', ''],
    ['copper_weight', 'Copper weight', ''],
    ['other_metal_weight', 'Other metal weight', ''],
    ['solder_weight', 'Solder / joint weight', 'Kept separate from the main alloy'],
];

const fromEntered = (item, f, unit) => item?.entered_weights?.[f] ?? (item ? { value: String(Number(item[f] ?? 0) || ''), unit: 'g' } : { value: '', unit });

export default function ItemForm({ item, categories, suppliers, karats, units, defaults, canCost }) {
    const editing = !!item;
    const fmt = useCurrency();
    const { tenant } = usePage().props;
    const unit = defaults.default_weight_unit ?? 'g';
    const { data, setData, post, processing, errors, progress, transform } = useForm({
        name: item?.name ?? '',
        category_id: item?.category_id ?? '',
        supplier_id: item?.supplier_id ?? '',
        barcode: item?.barcode ?? '',
        design_no: item?.design_no ?? '',
        entry_date: item?.entry_date ?? today(),
        karat: item?.karat ?? '22K',
        gold_purity: item?.gold_purity ?? '',
        verified_purity: item?.verified_purity ?? '',
        solder_purity: item?.solder_purity ?? '75',
        other_metal_desc: item?.other_metal_desc ?? '',
        making_type: item?.making_type ?? defaults.default_making_type,
        making_value: item?.making_value ?? defaults.default_making_value,
        wastage_type: item?.wastage_type ?? defaults.default_wastage_type,
        wastage_value: item?.wastage_value ?? defaults.default_wastage_value,
        stone_charges: item?.stone_charges ?? '',
        other_charges: item?.other_charges ?? '',
        purchase_cost: item?.purchase_cost ?? '',
        purchase_ref: item?.purchase_ref ?? '',
        notes: item?.notes ?? '',
        weights: Object.fromEntries(W.map(([f]) => [f, f === 'gold_alloy_weight' && item?.entered_weights && !item.entered_weights[f]?.value ? { value: '', unit } : fromEntered(item, f, unit)])),
        photos: [],
        remove_photos: [],
    });
    const [calc, setCalc] = useState(null);

    const karatPurity = karats[data.karat];
    useEffect(() => {
        if (!data.weights.gross_weight?.value && !data.weights.gross_weight?.tola) return;
        const t = setTimeout(async () => {
            try {
                const { data: r } = await axios.post(route('jw.items.calc'), {
                    ...data.weights, karat: data.karat, gold_purity: data.gold_purity || (karatPurity ?? ''), verified_purity: data.verified_purity, solder_purity: data.solder_purity,
                    making_type: data.making_type, making_value: data.making_value, wastage_type: data.wastage_type, wastage_value: data.wastage_value,
                    stone_charges: data.stone_charges, other_charges: data.other_charges,
                });
                setCalc(r);
            } catch {
                setCalc(null);
            }
        }, 350);
        return () => clearTimeout(t);
    }, [JSON.stringify(data.weights), data.karat, data.gold_purity, data.verified_purity, data.solder_purity, data.making_type, data.making_value, data.wastage_type, data.wastage_value, data.stone_charges, data.other_charges]);

    const submit = (e) => {
        e.preventDefault();
        transform((d) => {
            const out = { ...d };
            if (!out.gold_purity && karatPurity) out.gold_purity = karatPurity;
            return out;
        });
        post(editing ? route('jw.items.update', item.id) : route('jw.items.store'), { forceFormData: true });
    };
    const v = calc?.composition?.values;
    const pct = (x) => `${Number(x || 0).toFixed(2)}%`;

    return (
        <AppLayout title={editing ? `Edit ${item.item_code}` : 'Add jewellery item'}>
            <PageHeader title={editing ? `Edit ${item.item_code}` : 'Add jewellery item'} subtitle={editing ? item.name : 'The item code is generated automatically when you save.'} back={editing ? route('jw.items.show', item.id) : route('jw.items.index')} />
            <form onSubmit={submit} className="grid gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                    <Card title="Item details">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input className="sm:col-span-2" label="Item name / description" value={data.name} onChange={(e) => setData('name', e.target.value)} error={errors.name} placeholder="e.g. Ladies Ring with Zircon" autoFocus />
                            <Select label="Category" value={data.category_id} onChange={(e) => setData('category_id', e.target.value)} placeholder="Select" options={categories.map((c) => ({ value: c.id, label: c.name }))} error={errors.category_id} />
                            <Input label="Design / model no." value={data.design_no} onChange={(e) => setData('design_no', e.target.value)} />
                            <Input label="Date of entry" type="date" value={data.entry_date} onChange={(e) => setData('entry_date', e.target.value)} error={errors.entry_date} />
                            <Input label="Barcode / QR (optional)" value={data.barcode} onChange={(e) => setData('barcode', e.target.value)} hint="Leave blank to use the item code" />
                        </div>
                    </Card>

                    <Card title="Weight & metal composition">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {W.map(([f, l, h]) => (
                                <WeightInput key={f} label={l} hint={h} units={units} defaultUnit={unit} value={data.weights[f]} onChange={(val) => setData('weights', { ...data.weights, [f]: val })} error={errors[`weights.${f}.value`]} />
                            ))}
                        </div>
                        {errors.weights && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{errors.weights}</p>}
                        <div className="mt-5 grid gap-4 sm:grid-cols-4">
                            <Select label="Karat (declared)" value={data.karat} onChange={(e) => setData((d) => ({ ...d, karat: e.target.value, gold_purity: karats[e.target.value] ?? d.gold_purity }))} options={[...Object.keys(karats).map((k) => ({ value: k, label: k })), { value: 'Custom', label: 'Custom' }]} />
                            <Input label="Gold purity %" value={data.gold_purity || (karatPurity ?? '')} onChange={(e) => setData('gold_purity', e.target.value)} error={errors.gold_purity} />
                            <Input label="Verified purity % (tested)" value={data.verified_purity ?? ''} onChange={(e) => setData('verified_purity', e.target.value)} error={errors.verified_purity} hint="Optional, from testing" />
                            <Input label="Solder purity %" value={data.solder_purity} onChange={(e) => setData('solder_purity', e.target.value)} error={errors.solder_purity} />
                            <Input className="sm:col-span-4" label="Other metal / component description" value={data.other_metal_desc} onChange={(e) => setData('other_metal_desc', e.target.value)} />
                        </div>
                    </Card>

                    <Card title="Making, wastage & charges">
                        <div className="grid gap-4 sm:grid-cols-4">
                            <Select label="Making charge type" value={data.making_type} onChange={(e) => setData('making_type', e.target.value)} options={[{ value: 'per_gram', label: 'Per gram' }, { value: 'percent', label: '% of gold value' }, { value: 'fixed', label: 'Fixed amount' }, { value: 'per_piece', label: 'Per piece' }]} />
                            <Input label="Making value" value={data.making_value} onChange={(e) => setData('making_value', e.target.value)} error={errors.making_value} />
                            <Select label="Wastage type" value={data.wastage_type} onChange={(e) => setData('wastage_type', e.target.value)} options={[{ value: 'percent', label: '% of gold weight' }, { value: 'weight', label: 'Grams' }]} />
                            <Input label={data.wastage_type === 'weight' ? 'Wastage (g)' : 'Wastage %'} value={data.wastage_value} onChange={(e) => setData('wastage_value', e.target.value)} error={errors.wastage_value} />
                            <Input label="Stone / gem charges" value={data.stone_charges} onChange={(e) => setData('stone_charges', e.target.value)} />
                            <Input label="Other labour / design" value={data.other_charges} onChange={(e) => setData('other_charges', e.target.value)} />
                        </div>
                    </Card>

                    <Card title="Purchase & notes">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Select label="Supplier / karigar" value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)} placeholder="None" options={suppliers.map((s) => ({ value: s.id, label: s.company || s.name }))} />
                            {canCost && <Input label="Purchase cost" value={data.purchase_cost} onChange={(e) => setData('purchase_cost', e.target.value)} error={errors.purchase_cost} />}
                            <Input label="Purchase bill no." value={data.purchase_ref} onChange={(e) => setData('purchase_ref', e.target.value)} />
                            <Textarea className="sm:col-span-3" label="Internal notes" value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </div>
                    </Card>
                </div>

                <div className="space-y-6">
                    <div className="sticky top-20 space-y-6">
                        <Card title={<span className="flex items-center gap-2"><Calculator className="h-4 w-4" /> Live calculation</span>}>
                            {v ? (
                                <>
                                    <dl className="space-y-1.5 text-sm">
                                        {[
                                            ['Net metal', grams(v.net_metal_weight)],
                                            ['Gold alloy', grams(v.gold_alloy_weight)],
                                            ['Gold-bearing (alloy + solder)', grams(v.gold_bearing_weight)],
                                            ['Fine gold (24K equivalent)', grams(v.fine_gold_weight)],
                                            ['Purity used for price', pct(v.effective_purity)],
                                            ['Calculated fineness', `${pct(v.calculated_purity)} · ${v.calculated_karat}K`],
                                            ['Gold / silver / copper / solder', `${pct(v.gold_percent)} · ${pct(v.silver_percent)} · ${pct(v.copper_percent)} · ${pct(v.solder_percent)}`],
                                        ].map(([k, val]) => (
                                            <div key={k} className="flex justify-between gap-3"><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold text-slate-800">{val}</dd></div>
                                        ))}
                                    </dl>
                                    {calc.composition.warnings.map((w) => (
                                        <p key={w} className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" />{w}</p>
                                    ))}
                                    {calc.composition.errors.map((w) => (
                                        <p key={w} className="mt-3 flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700"><AlertTriangle className="h-4 w-4 shrink-0" />{w}</p>
                                    ))}
                                    {calc.price && (
                                        <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                                            <div className="flex justify-between"><span className="text-slate-500">Gold value</span><span>{fmt(calc.price.metal_value)}</span></div>
                                            <div className="flex justify-between"><span className="text-slate-500">Making</span><span>{fmt(calc.price.making_charge)}</span></div>
                                            <div className="flex justify-between"><span className="text-slate-500">Wastage</span><span>{fmt(calc.price.wastage_charge)}</span></div>
                                            <div className="flex justify-between"><span className="text-slate-500">Stones + other</span><span>{fmt(Number(calc.price.stone_charges) + Number(calc.price.other_charges))}</span></div>
                                            <div className="flex justify-between border-t border-slate-100 pt-2 text-lg font-bold text-amber-700"><span>Price today</span><span>{fmt(calc.price.line_total)}</span></div>
                                            {!calc.rate_set && <p className="text-xs text-amber-700">No gold rate entered yet, price shows as zero.</p>}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className="text-sm text-slate-500">Enter the gross weight to see net metal, fine gold and today's price.</p>
                            )}
                        </Card>

                        <Card title="Photos">
                            <div className="grid grid-cols-3 gap-2">
                                {(item?.photo_urls ?? []).map((url, idx) => {
                                    const path = item.photos[idx];
                                    const removed = data.remove_photos.includes(path);
                                    return (
                                        <div key={path} className={`relative overflow-hidden rounded-lg border ${removed ? 'opacity-30' : ''}`}>
                                            <img src={url} className="h-20 w-full object-cover" alt="" />
                                            <button type="button" className="absolute top-1 right-1 rounded-full bg-white/90 p-0.5" onClick={() => setData('remove_photos', removed ? data.remove_photos.filter((p) => p !== path) : [...data.remove_photos, path])}><X className="h-3 w-3" /></button>
                                        </div>
                                    );
                                })}
                                {data.photos.map((f, idx) => (
                                    <div key={idx} className="relative overflow-hidden rounded-lg border">
                                        <img src={URL.createObjectURL(f)} className="h-20 w-full object-cover" alt="" />
                                        <button type="button" className="absolute top-1 right-1 rounded-full bg-white/90 p-0.5" onClick={() => setData('photos', data.photos.filter((_, i) => i !== idx))}><X className="h-3 w-3" /></button>
                                    </div>
                                ))}
                                <label className="grid h-20 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-brand-400">
                                    <ImagePlus className="h-6 w-6" />
                                    <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setData('photos', [...data.photos, ...Array.from(e.target.files)])} />
                                </label>
                            </div>
                            {progress && <div className="mt-2 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-500" style={{ width: `${progress.percentage}%` }} /></div>}
                            {errors['photos.0'] && <p className="mt-1 text-xs text-rose-600">{errors['photos.0']}</p>}
                        </Card>

                        <Button type="submit" size="lg" className="w-full" loading={processing}>{editing ? 'Save changes' : 'Add to stock'}</Button>
                    </div>
                </div>
            </form>
        </AppLayout>
    );
}

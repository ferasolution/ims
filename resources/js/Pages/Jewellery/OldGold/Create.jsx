import { useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import RateStrip from '@/Components/RateStrip';
import WeightInput from '@/Components/WeightInput';
import { Button, Card, Input, PageHeader, Select, Textarea, cx } from '@/Components/ui';
import { grams, useCurrency } from '@/lib/format';

export default function OldGoldCreate({ customers, karats, units, deduction, canRate }) {
    const fmt = useCurrency();
    const { data, setData, post, processing, errors } = useForm({
        customer_id: '', new_customer: { name: '', phone: '' }, description: '',
        gross_weight: { value: '', unit: 'g' }, stone_deduction: { value: '', unit: 'g' },
        karat: '21K', tested_purity: '', deduction_percent: deduction, buy_rate_per_gram: '', settlement: 'cash', photo: null, notes: '',
    });
    const [q, setQ] = useState(null);
    const [qErr, setQErr] = useState(null);

    useEffect(() => {
        if (!Number(data.gross_weight?.value) && !Number(data.gross_weight?.tola)) return setQ(null);
        const t = setTimeout(async () => {
            try {
                const { data: r } = await axios.post(route('jw.oldgold.quote'), {
                    gross_weight: data.gross_weight, stone_deduction: data.stone_deduction, karat: data.karat, tested_purity: data.tested_purity,
                    deduction_percent: data.deduction_percent, buy_rate_per_gram: data.buy_rate_per_gram,
                });
                setQ(r);
                setQErr(null);
            } catch (e) {
                setQErr(Object.values(e.response?.data?.errors ?? { x: ['Check the values'] }).flat().join(' '));
            }
        }, 300);
        return () => clearTimeout(t);
    }, [JSON.stringify([data.gross_weight, data.stone_deduction, data.karat, data.tested_purity, data.deduction_percent, data.buy_rate_per_gram])]);

    return (
        <AppLayout title="Buy old gold">
            <PageHeader title="Buy old gold" subtitle="For exchange against new jewellery, add old gold directly on the POS bill instead." back={route('jw.oldgold.index')} />
            <div className="mb-5"><RateStrip compact /></div>
            <form className="grid gap-6 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); post(route('jw.oldgold.store'), { forceFormData: true }); }}>
                <div className="space-y-6 lg:col-span-2">
                    <Card title="Customer">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Select className="sm:col-span-3" label="Existing customer" value={data.customer_id} onChange={(e) => setData('customer_id', e.target.value)} placeholder="New / walk-in customer" options={customers.map((c) => ({ value: c.id, label: `${c.name} ${c.phone ? `(${c.phone})` : ''}` }))} error={errors.customer_id} />
                            {!data.customer_id && (
                                <>
                                    <Input className="sm:col-span-2" label="New customer name" value={data.new_customer.name} onChange={(e) => setData('new_customer', { ...data.new_customer, name: e.target.value })} />
                                    <Input label="Mobile" value={data.new_customer.phone} onChange={(e) => setData('new_customer', { ...data.new_customer, phone: e.target.value })} />
                                </>
                            )}
                        </div>
                    </Card>
                    <Card title="Old jewellery">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input className="sm:col-span-2" label="Description" value={data.description} onChange={(e) => setData('description', e.target.value)} error={errors.description} placeholder="e.g. Pair of old bangles, broken chain" />
                            <WeightInput label="Gross weight" units={units} value={data.gross_weight} onChange={(v) => setData('gross_weight', v)} error={errors.gross_weight} />
                            <WeightInput label="Stone / non-gold deduction" units={units} value={data.stone_deduction} onChange={(v) => setData('stone_deduction', v)} />
                            <Select label="Karat" value={data.karat} onChange={(e) => setData('karat', e.target.value)} options={karats.map((k) => ({ value: k, label: k }))} />
                            <Input label="Tested purity % (from testing)" value={data.tested_purity} onChange={(e) => setData('tested_purity', e.target.value)} error={errors.tested_purity} hint="Leave blank to use the karat" />
                            <Input label="Melting / service deduction %" value={data.deduction_percent} onChange={(e) => setData('deduction_percent', e.target.value)} />
                            {canRate && <Input label="Buying rate per gram (24K)" value={data.buy_rate_per_gram} onChange={(e) => setData('buy_rate_per_gram', e.target.value)} hint="Leave blank to use today's buying rate" />}
                            <div className="sm:col-span-2">
                                <label className="label">Photo</label>
                                <input type="file" accept="image/*" capture="environment" onChange={(e) => setData('photo', e.target.files[0])} className="text-sm" />
                            </div>
                            <Textarea className="sm:col-span-2" label="Notes" value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </div>
                    </Card>
                </div>
                <div className="space-y-6">
                    <Card title="Valuation">
                        {qErr && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{qErr}</p>}
                        {q ? (
                            <dl className="space-y-2 text-sm">
                                <div className="flex justify-between"><dt className="text-slate-500">Net weight</dt><dd>{grams(q.net_weight)}</dd></div>
                                <div className="flex justify-between"><dt className="text-slate-500">Purity</dt><dd>{Number(q.tested_purity).toFixed(2)}%</dd></div>
                                <div className="flex justify-between"><dt className="text-slate-500">Fine gold</dt><dd className="font-semibold">{grams(q.fine_gold_weight)}</dd></div>
                                <div className="flex justify-between"><dt className="text-slate-500">Buying rate</dt><dd>{fmt(q.buy_rate_per_gram)} / g</dd></div>
                                <div className="flex justify-between"><dt className="text-slate-500">Value</dt><dd>{fmt(q.value)}</dd></div>
                                <div className="flex justify-between"><dt className="text-slate-500">Deduction</dt><dd>-{fmt(q.deduction_amount)}</dd></div>
                                <div className="flex justify-between border-t border-slate-100 pt-2 text-xl font-bold text-amber-700"><dt>Pay customer</dt><dd>{fmt(q.final_amount)}</dd></div>
                            </dl>
                        ) : (
                            <p className="text-sm text-slate-500">Enter the weight to see the value.</p>
                        )}
                    </Card>
                    <Card title="Settlement">
                        <div className="grid grid-cols-2 gap-2">
                            {[['cash', 'Pay cash now'], ['credit', 'Keep as credit']].map(([k, l]) => (
                                <button type="button" key={k} onClick={() => setData('settlement', k)} className={cx('rounded-lg border-2 px-2 py-3 text-sm font-semibold', data.settlement === k ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600')}>{l}</button>
                            ))}
                        </div>
                        {data.settlement === 'credit' && <p className="mt-2 text-xs text-slate-500">The amount is added to the customer's ledger and can be used on a future purchase.</p>}
                    </Card>
                    <Button type="submit" size="lg" className="w-full" loading={processing} disabled={!q}>Save & print receipt</Button>
                </div>
            </form>
        </AppLayout>
    );
}

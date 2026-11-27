import { useForm } from '@inertiajs/react';
import { ImagePlus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, PageHeader, Select, StatusBadge, Textarea, Toggle } from '@/Components/ui';
import { date, money, usePermissions } from '@/lib/format';

export default function Settings({ business, logo, settings, plan, trialEndsAt, jewellery, branches }) {
    const can = usePermissions();
    const { data, setData, post, processing, errors, transform } = useForm({ ...business, logo: null, settings });
    const set = (k, v) => setData('settings', { ...data.settings, [k]: v });

    return (
        <AppLayout title="Settings">
            <PageHeader title="Settings" subtitle="Business profile, tax and document numbering." />
            <form
                className="grid gap-6 lg:grid-cols-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    transform((d) => ({ ...d, settings: { ...d.settings, low_stock_alerts: d.settings.low_stock_alerts ? 1 : 0 } }));
                    post(route('settings.update'), { forceFormData: true, preserveScroll: true });
                }}
            >
                <div className="space-y-6 lg:col-span-2">
                    <Card title="Business profile">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Business name" value={data.name} onChange={(e) => setData('name', e.target.value)} error={errors.name} />
                            <Input label="Email" value={data.email ?? ''} onChange={(e) => setData('email', e.target.value)} error={errors.email} />
                            <Input label="Phone" value={data.phone ?? ''} onChange={(e) => setData('phone', e.target.value)} error={errors.phone} />
                            <Input label="Address" value={data.address ?? ''} onChange={(e) => setData('address', e.target.value)} error={errors.address} />
                        </div>
                    </Card>
                    <Card title="Sales & tax">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input label="Currency symbol" value={data.settings.currency_symbol} onChange={(e) => set('currency_symbol', e.target.value)} error={errors['settings.currency_symbol']} />
                            <Input label="Default sales tax %" type="number" step="0.001" value={data.settings.default_tax_rate} onChange={(e) => set('default_tax_rate', e.target.value)} error={errors['settings.default_tax_rate']} hint="Applied to new products" />
                            <div />
                            <Input label="Invoice prefix" value={data.settings.invoice_prefix} onChange={(e) => set('invoice_prefix', e.target.value)} error={errors['settings.invoice_prefix']} />
                            <Input label="Purchase prefix" value={data.settings.purchase_prefix} onChange={(e) => set('purchase_prefix', e.target.value)} error={errors['settings.purchase_prefix']} />
                            <div />
                            <Input className="sm:col-span-3" label="Receipt footer" value={data.settings.receipt_footer ?? ''} onChange={(e) => set('receipt_footer', e.target.value)} />
                        </div>
                        <div className="mt-4"><Toggle checked={!!data.settings.low_stock_alerts} onChange={(v) => set('low_stock_alerts', v)} label="Show low stock alerts" /></div>
                    </Card>
                    {jewellery && (
                        <>
                            <Card title="Weight units (verify with your local practice)">
                                <div className="grid gap-4 sm:grid-cols-4">
                                    <Input label="1 Tola = grams" value={data.settings.tola_g} onChange={(e) => set('tola_g', e.target.value)} error={errors['settings.tola_g']} />
                                    <Input label="1 Masha = grams" value={data.settings.masha_g} onChange={(e) => set('masha_g', e.target.value)} error={errors['settings.masha_g']} />
                                    <Input label="1 Ratti = grams" value={data.settings.ratti_g} onChange={(e) => set('ratti_g', e.target.value)} error={errors['settings.ratti_g']} />
                                    <Input label="1 Point = grams" value={data.settings.point_g} onChange={(e) => set('point_g', e.target.value)} error={errors['settings.point_g']} hint="Shops differ, please confirm" />
                                    <Input label="Weight decimals shown" type="number" value={data.settings.weight_decimals} onChange={(e) => set('weight_decimals', e.target.value)} />
                                    <Select label="Default entry unit" value={data.settings.default_weight_unit} onChange={(e) => set('default_weight_unit', e.target.value)} options={['g', 'tola', 'masha', 'ratti'].map((u) => ({ value: u, label: u }))} />
                                    <Input label="Currency decimals" type="number" value={data.settings.currency_decimals} onChange={(e) => set('currency_decimals', e.target.value)} />
                                    <Input label="Timezone" value={data.settings.timezone} onChange={(e) => set('timezone', e.target.value)} error={errors['settings.timezone']} />
                                </div>
                            </Card>
                            <Card title="Pricing defaults">
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <Select label="Pricing method" value={data.settings.pricing_method} onChange={(e) => set('pricing_method', e.target.value)} options={[{ value: 'fine', label: 'Fine gold x 24K rate' }, { value: 'karat', label: 'Alloy weight x karat rate' }, { value: 'metals', label: 'Gold and silver valued separately' }]} />
                                    <Select label="Default making type" value={data.settings.default_making_type} onChange={(e) => set('default_making_type', e.target.value)} options={[{ value: 'per_gram', label: 'Per gram' }, { value: 'percent', label: '% of gold value' }, { value: 'fixed', label: 'Fixed' }, { value: 'per_piece', label: 'Per piece' }]} />
                                    <Input label="Default making value" value={data.settings.default_making_value} onChange={(e) => set('default_making_value', e.target.value)} />
                                    <Select label="Default wastage type" value={data.settings.default_wastage_type} onChange={(e) => set('default_wastage_type', e.target.value)} options={[{ value: 'percent', label: '% of gold weight' }, { value: 'weight', label: 'Grams' }]} />
                                    <Input label="Default wastage value" value={data.settings.default_wastage_value} onChange={(e) => set('default_wastage_value', e.target.value)} />
                                    <Input label="Old gold deduction %" value={data.settings.old_gold_deduction_percent} onChange={(e) => set('old_gold_deduction_percent', e.target.value)} />
                                    <Input label="Item code prefix" value={data.settings.item_prefix} onChange={(e) => set('item_prefix', e.target.value)} error={errors['settings.item_prefix']} />
                                    <Textarea className="sm:col-span-3" label="Invoice terms" value={data.settings.invoice_terms ?? ''} onChange={(e) => set('invoice_terms', e.target.value)} />
                                </div>
                            </Card>
                        </>
                    )}
                    {can('settings.edit') && <Button type="submit" loading={processing}>Save settings</Button>}
                </div>
                <div className="space-y-6">
                    <Card title="Logo">
                        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 p-6 text-sm text-slate-500 hover:border-brand-400">
                            {data.logo ? <img src={URL.createObjectURL(data.logo)} className="h-20 object-contain" alt="" /> : logo ? <img src={logo} className="h-20 object-contain" alt="" /> : <ImagePlus className="h-8 w-8" />}
                            Upload logo for receipts and invoices
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => setData('logo', e.target.files[0])} />
                        </label>
                        {errors.logo && <p className="mt-1 text-xs text-rose-600">{errors.logo}</p>}
                    </Card>
                    <Card title="Subscription">
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between"><span className="text-slate-500">Plan</span><span className="font-semibold">{plan?.name ?? 'None'}</span></div>
                            {plan && <div className="flex justify-between"><span className="text-slate-500">Price</span><span>{money(plan.price_monthly)}/month</span></div>}
                            <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge status={business.status} /></div>
                            {business.status === 'trial' && trialEndsAt && <div className="flex justify-between"><span className="text-slate-500">Trial ends</span><span>{date(trialEndsAt)}</span></div>}
                            {plan && (
                                <div className="flex flex-wrap gap-1 pt-2">
                                    <Badge>{plan.max_branches} branches</Badge><Badge>{plan.max_users} users</Badge><Badge>{plan.max_products.toLocaleString()} products</Badge>
                                </div>
                            )}
                            <p className="pt-2 text-xs text-slate-500">Your store URL: <span className="font-mono">{window.location.host}/{business.slug}</span></p>
                            <p className="text-xs text-slate-500">To change plan, contact Fera Solution support.</p>
                            {branches?.some((b) => b.is_locked) && (
                                <div className="pt-2">
                                    <div className="text-xs font-semibold text-slate-500 uppercase">Branches</div>
                                    {branches.map((b) => <div key={b.id} className="flex justify-between text-sm"><span>{b.name}</span>{b.is_locked ? <Badge>Locked</Badge> : <Badge color="green">Active</Badge>}</div>)}
                                </div>
                            )}
                        </div>
                    </Card>
                </div>
            </form>
        </AppLayout>
    );
}

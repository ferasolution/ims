import { useForm } from '@inertiajs/react';
import { ImagePlus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, Button, Card, Input, PageHeader, StatusBadge, Toggle } from '@/Components/ui';
import { date, money, usePermissions } from '@/lib/format';

export default function Settings({ business, logo, settings, plan, trialEndsAt }) {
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
                        </div>
                    </Card>
                </div>
            </form>
        </AppLayout>
    );
}

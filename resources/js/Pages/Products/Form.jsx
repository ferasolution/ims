import { useForm, usePage } from '@inertiajs/react';
import { RefreshCw, ImagePlus } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Button, Card, Input, PageHeader, Select, Textarea, Toggle } from '@/Components/ui';
import { money } from '@/lib/format';

const randomEan = () => {
    const base = '2' + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join('');
    const sum = base.split('').reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
    return base + ((10 - (sum % 10)) % 10);
};

export default function ProductForm({ product, categories, brands, units, defaultTax, pharmacy = false, suppliers = [] }) {
    const editing = !!product;
    const { tenant } = usePage().props;
    const sym = tenant?.settings?.currency_symbol ?? '$';
    const dp = Number(tenant?.settings?.currency_decimals ?? 2);
    const m = (v) => money(v, sym, dp);
    const { data, setData, post, processing, errors, progress, transform } = useForm({
        name: product?.name ?? '',
        sku: product?.sku ?? '',
        barcode: product?.barcode ?? '',
        barcode_type: product?.barcode_type ?? 'EAN13',
        category_id: product?.category_id ?? '',
        brand_id: product?.brand_id ?? '',
        unit_id: product?.unit_id ?? units.find((u) => u.short_name === 'pc')?.id ?? '',
        cost_price: product?.cost_price ?? '',
        price: product?.price ?? '',
        tax_rate: product?.tax_rate ?? defaultTax,
        alert_quantity: product?.alert_quantity ?? 10,
        description: product?.description ?? '',
        is_active: product?.is_active ?? true,
        opening_stock: '',
        opening_batch_no: '',
        opening_exp_date: '',
        potency: product?.potency ?? '',
        form: product?.form ?? '',
        manufacturer: product?.manufacturer ?? '',
        pack_size: product?.pack_size ?? '',
        loose_unit: product?.loose_unit ?? '',
        loose_price: product?.loose_price ?? '',
        allow_loose: product?.allow_loose ?? false,
        reorder_quantity: product?.reorder_quantity ?? '',
        supplier_id: product?.supplier_id ?? '',
        image: null,
        remove_image: false,
    });

    const margin = Number(data.price) > 0 ? ((Number(data.price) - Number(data.cost_price || 0)) / Number(data.price)) * 100 : 0;

    const submit = (e) => {
        e.preventDefault();
        transform((d) => ({ ...d, is_active: d.is_active ? 1 : 0, remove_image: d.remove_image ? 1 : 0, allow_loose: d.allow_loose ? 1 : 0 }));
        const opts = { forceFormData: true };
        if (editing) post(route('products.update', product.id), opts);
        else post(route('products.store'), opts);
    };

    return (
        <AppLayout title={editing ? `Edit ${product.name}` : 'Add product'}>
            <PageHeader title={editing ? 'Edit product' : 'Add product'} back={editing ? route('products.show', product.id) : route('products.index')} />
            <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    <Card title="Product details">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input className="sm:col-span-2" label="Product name" value={data.name} onChange={(e) => setData('name', e.target.value)} error={errors.name} autoFocus />
                            <Select label="Category" value={data.category_id} onChange={(e) => setData('category_id', e.target.value)} error={errors.category_id} placeholder="None" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                            <Select label="Brand" value={data.brand_id} onChange={(e) => setData('brand_id', e.target.value)} error={errors.brand_id} placeholder="None" options={brands.map((c) => ({ value: c.id, label: c.name }))} />
                            <Select label="Unit" value={data.unit_id} onChange={(e) => setData('unit_id', e.target.value)} error={errors.unit_id} placeholder="None" options={units.map((u) => ({ value: u.id, label: `${u.name} (${u.short_name})` }))} />
                            <Input label="Low stock alert at" type="number" step="0.01" value={data.alert_quantity} onChange={(e) => setData('alert_quantity', e.target.value)} error={errors.alert_quantity} />
                            <Textarea className="sm:col-span-2" label="Description" value={data.description ?? ''} onChange={(e) => setData('description', e.target.value)} error={errors.description} />
                        </div>
                    </Card>

                    {pharmacy && (
                        <Card title="Medicine details">
                            <div className="grid gap-4 sm:grid-cols-3">
                                <Input label="Potency" value={data.potency} onChange={(e) => setData('potency', e.target.value)} error={errors.potency} placeholder="30, 200, 1M, Q, 6X" />
                                <Select label="Form" value={data.form} onChange={(e) => setData('form', e.target.value)} placeholder="None" options={['Dilution', 'Mother Tincture', 'Biochemic', 'Bio Combination', 'Tablet', 'Syrup', 'Drops', 'Ointment', 'Globules', 'Other'].map((v) => ({ value: v, label: v }))} />
                                <Input label="Manufacturer" value={data.manufacturer} onChange={(e) => setData('manufacturer', e.target.value)} placeholder="Schwabe, SBL, Masood..." />
                                <Select label="Main supplier" value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)} placeholder="None" options={suppliers.map((x) => ({ value: x.id, label: x.company || x.name }))} />
                                <Input label="Reorder quantity" type="number" step="0.01" value={data.reorder_quantity} onChange={(e) => setData('reorder_quantity', e.target.value)} hint="How much to order when low" />
                            </div>
                            <div className="mt-5 rounded-xl border border-sky-100 bg-sky-50/50 p-4">
                                <Toggle checked={!!data.allow_loose} onChange={(v) => setData('allow_loose', v)} label="Sell loose (10ml, 20ml, 10 tab...)" />
                                {data.allow_loose && (
                                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                                        <Select label="Loose unit" value={data.loose_unit} onChange={(e) => setData('loose_unit', e.target.value)} error={errors.loose_unit} placeholder="Choose" options={['ml', 'tab', 'g', 'drop', 'pill'].map((v) => ({ value: v, label: v }))} />
                                        <Input label={`Pack size (${data.loose_unit || 'units'} per bottle/pack)`} type="number" step="0.001" value={data.pack_size} onChange={(e) => setData('pack_size', e.target.value)} error={errors.pack_size} />
                                        <Input label={`Price per ${data.loose_unit || 'unit'} (${sym})`} type="number" step="0.01" value={data.loose_price} onChange={(e) => setData('loose_price', e.target.value)} error={errors.loose_price}
                                            hint={Number(data.pack_size) > 0 && Number(data.price) > 0 ? `Pack price / size = ${m(Number(data.price) / Number(data.pack_size))}` : undefined} />
                                    </div>
                                )}
                            </div>
                        </Card>
                    )}

                    <Card title="Pricing">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input label={`Cost price (${sym})`} type="number" step="0.01" value={data.cost_price} onChange={(e) => setData('cost_price', e.target.value)} error={errors.cost_price} />
                            <Input label={`Selling price (${sym})`} type="number" step="0.01" value={data.price} onChange={(e) => setData('price', e.target.value)} error={errors.price} />
                            <Input label="Sales tax (%)" type="number" step="0.001" value={data.tax_rate} onChange={(e) => setData('tax_rate', e.target.value)} error={errors.tax_rate} hint={pharmacy ? 'Usually 0 for medicines' : 'Use 0 for tax-exempt groceries'} />
                        </div>
                        <div className="mt-4 flex flex-wrap gap-6 rounded-lg bg-slate-50 px-4 py-3 text-sm">
                            <span className="text-slate-600">Profit per unit: <strong className="text-slate-900">{m(Number(data.price || 0) - Number(data.cost_price || 0))}</strong></span>
                            <span className="text-slate-600">Margin: <strong className={margin < 15 ? 'text-amber-600' : 'text-emerald-600'}>{margin.toFixed(1)}%</strong></span>
                            <span className="text-slate-600">Price with tax: <strong className="text-slate-900">{m(Number(data.price || 0) * (1 + Number(data.tax_rate || 0) / 100))}</strong></span>
                        </div>
                    </Card>

                    {!editing && (
                        <Card title="Opening stock">
                            <Input label="Quantity on hand in the current branch" type="number" step="0.01" value={data.opening_stock} onChange={(e) => setData('opening_stock', e.target.value)} error={errors.opening_stock} hint="Optional. Recorded as an opening stock movement." />
                            {pharmacy && (
                                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                    <Input label="Batch no." value={data.opening_batch_no} onChange={(e) => setData('opening_batch_no', e.target.value)} />
                                    <Input label="Expiry date" type="date" value={data.opening_exp_date} onChange={(e) => setData('opening_exp_date', e.target.value)} error={errors.opening_exp_date} />
                                </div>
                            )}
                        </Card>
                    )}
                </div>

                <div className="space-y-6">
                    <Card title="Barcode">
                        <div className="space-y-4">
                            <Input label="SKU" value={data.sku} onChange={(e) => setData('sku', e.target.value)} error={errors.sku} hint="Leave empty to auto-generate" />
                            <div>
                                <label className="label">Barcode</label>
                                <div className="flex gap-2">
                                    <input className="input" value={data.barcode ?? ''} onChange={(e) => setData('barcode', e.target.value)} placeholder="Scan or type" />
                                    <Button variant="secondary" onClick={() => setData((d) => ({ ...d, barcode: randomEan(), barcode_type: 'EAN13' }))} title="Generate EAN-13">
                                        <RefreshCw className="h-4 w-4" />
                                    </Button>
                                </div>
                                {errors.barcode && <p className="mt-1 text-xs text-rose-600">{errors.barcode}</p>}
                            </div>
                            <Select label="Symbology" value={data.barcode_type} onChange={(e) => setData('barcode_type', e.target.value)} options={['EAN13', 'UPC', 'CODE128', 'CODE39'].map((v) => ({ value: v, label: v }))} />
                            {(data.barcode || data.sku) && (
                                <div className="flex justify-center rounded-lg border border-dashed border-slate-300 bg-white p-3">
                                    <Barcode value={data.barcode || data.sku} format={data.barcode ? data.barcode_type : 'CODE128'} />
                                </div>
                            )}
                        </div>
                    </Card>

                    <Card title="Image & status">
                        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 hover:border-brand-400">
                            {data.image ? (
                                <img src={URL.createObjectURL(data.image)} className="h-28 object-contain" alt="" />
                            ) : product?.image_url && !data.remove_image ? (
                                <img src={product.image_url} className="h-28 object-contain" alt="" />
                            ) : (
                                <ImagePlus className="h-8 w-8 text-slate-400" />
                            )}
                            <span>Click to upload (max 2 MB)</span>
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => setData('image', e.target.files[0])} />
                        </label>
                        {progress && <div className="mt-2 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-500" style={{ width: `${progress.percentage}%` }} /></div>}
                        {errors.image && <p className="mt-1 text-xs text-rose-600">{errors.image}</p>}
                        {product?.image_url && !data.image && (
                            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                                <input type="checkbox" checked={data.remove_image} onChange={(e) => setData('remove_image', e.target.checked)} /> Remove current image
                            </label>
                        )}
                        <div className="mt-4">
                            <Toggle checked={data.is_active} onChange={(v) => setData('is_active', v)} label={data.is_active ? 'Active, available for sale' : 'Inactive, hidden from POS'} />
                        </div>
                    </Card>

                    <Button type="submit" size="lg" className="w-full" loading={processing}>
                        {editing ? 'Save changes' : 'Create product'}
                    </Button>
                </div>
            </form>
        </AppLayout>
    );
}

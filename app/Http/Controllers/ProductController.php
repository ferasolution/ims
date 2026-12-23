<?php

namespace App\Http\Controllers;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\SaleItem;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $branchId = $this->branchId();
        $filters = $request->only(['search', 'category', 'brand', 'stock', 'status']);

        $products = Product::query()
            ->with(['category:id,name', 'brand:id,name', 'unit:id,short_name'])
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->select('products.*')
            ->selectRaw('COALESCE(stocks.quantity, 0) as stock')
            ->search($filters['search'] ?? null)
            ->when($filters['category'] ?? null, fn ($q, $v) => $q->where('products.category_id', $v))
            ->when($filters['brand'] ?? null, fn ($q, $v) => $q->where('products.brand_id', $v))
            ->when(($filters['status'] ?? null) === 'inactive', fn ($q) => $q->where('products.is_active', false))
            ->when(($filters['status'] ?? null) === 'active', fn ($q) => $q->where('products.is_active', true))
            ->when(($filters['stock'] ?? null) === 'low', fn ($q) => $q->whereRaw('COALESCE(stocks.quantity, 0) <= products.alert_quantity'))
            ->when(($filters['stock'] ?? null) === 'out', fn ($q) => $q->whereRaw('COALESCE(stocks.quantity, 0) <= 0'))
            ->orderBy('products.name')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Products/Index', [
            'products' => $products,
            'filters' => $filters,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'brands' => Brand::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function create()
    {
        return Inertia::render('Products/Form', $this->formData() + ['product' => null]);
    }

    public function store(Request $request, StockService $stock)
    {
        $plan = $this->tenant()->plan;
        if ($plan && Product::count() >= $plan->max_products) {
            return back()->with('error', "Your {$plan->name} plan allows {$plan->max_products} products. Upgrade to add more.");
        }
        $data = $this->validated($request);
        $opening = (float) $request->input('opening_stock', 0);

        $product = DB::transaction(function () use ($data, $request, $opening, $stock) {
            $data['image'] = $this->storeImage($request);
            $product = Product::create($data);
            if ($opening > 0) {
                $stock->move($product->id, $this->branchId(), $opening, 'opening', 'OPENING', $product, 'Opening stock',
                    batches: [['batch_no' => $request->input('opening_batch_no') ?: 'OPENING', 'exp_date' => $request->input('opening_exp_date') ?: null, 'qty' => $opening, 'cost' => $product->cost_price]]);
            }

            return $product;
        });

        return redirect()->route('products.show', $product)->with('success', 'Product created.');
    }

    public function show(Product $product)
    {
        $product->load(['category:id,name', 'brand:id,name', 'unit:id,name,short_name']);

        $stocks = Stock::with('branch:id,name')->where('product_id', $product->id)->get();
        $movements = StockMovement::with(['branch:id,name', 'user:id,name'])
            ->where('product_id', $product->id)->latest('id')->limit(25)->get();

        $sold = SaleItem::join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.tenant_id', $this->tenant()->id)
            ->where('sale_items.product_id', $product->id)
            ->where('sales.sale_date', '>=', now()->subDays(30))
            ->selectRaw('COALESCE(SUM(sale_items.quantity),0) as qty, COALESCE(SUM(sale_items.subtotal),0) as revenue')
            ->first();

        return Inertia::render('Products/Show', [
            'batches' => \App\Models\ProductBatch::with('branch:id,name')->where('product_id', $product->id)->where('quantity', '>', 0)->orderBy('exp_date')->get(),
            'product' => $product,
            'stocks' => $stocks,
            'movements' => $movements,
            'sold30' => ['qty' => (float) $sold->qty, 'revenue' => (float) $sold->revenue],
        ]);
    }

    public function edit(Product $product)
    {
        return Inertia::render('Products/Form', $this->formData() + ['product' => $product]);
    }

    public function update(Request $request, Product $product)
    {
        $data = $this->validated($request, $product);
        if ($request->hasFile('image')) {
            if ($product->image) {
                Storage::disk('public')->delete($product->image);
            }
            $data['image'] = $this->storeImage($request);
        } elseif ($request->boolean('remove_image') && $product->image) {
            Storage::disk('public')->delete($product->image);
            $data['image'] = null;
        }
        $product->update($data);

        return redirect()->route('products.show', $product)->with('success', 'Product updated.');
    }

    public function destroy(Product $product)
    {
        $used = SaleItem::where('product_id', $product->id)->exists()
            || DB::table('purchase_items')->where('product_id', $product->id)->exists();

        if ($used) {
            $product->update(['is_active' => false]);

            return redirect()->route('products.index')->with('success', 'Product has transactions, so it was deactivated instead of deleted.');
        }

        if ($product->image) {
            Storage::disk('public')->delete($product->image);
        }
        $product->delete();

        return redirect()->route('products.index')->with('success', 'Product deleted.');
    }

    /** JSON search used by purchase, sale, transfer and adjustment forms. */
    public function search(Request $request)
    {
        $branchId = $request->integer('branch_id') ?: $this->branchId();
        if ($branchId !== $this->branchId() && ! $request->user()->canAccessAllBranches()) {
            $branchId = $this->branchId();
        }
        $q = trim((string) $request->query('q'));

        $products = Product::query()
            ->where('products.is_active', true)
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->select('products.id', 'products.name', 'products.sku', 'products.barcode', 'products.barcode_type', 'products.price', 'products.cost_price', 'products.tax_rate')
            ->selectRaw('COALESCE(stocks.quantity, 0) as stock')
            ->when($q !== '', fn ($query) => $query->search($q))
            ->when($q !== '', fn ($query) => $query->orderByRaw('CASE WHEN products.barcode = ? OR products.sku = ? THEN 0 ELSE 1 END', [$q, $q]))
            ->orderBy('products.name')
            ->limit($request->integer('limit') > 0 ? min(50, $request->integer('limit')) : 15)
            ->get();

        return response()->json(['products' => $products]);
    }

    public function labels(Request $request)
    {
        $ids = array_filter(explode(',', (string) $request->query('ids')));
        $products = Product::query()
            ->when($ids, fn ($q) => $q->whereIn('id', $ids), fn ($q) => $q->whereRaw('1 = 0')) // nothing preselected: start with an empty print list
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name', 'sku', 'barcode', 'barcode_type', 'price']);

        return Inertia::render('Products/Labels', ['products' => $products]);
    }

    public function export()
    {
        $branchId = $this->branchId();
        $rows = Product::with(['category:id,name', 'brand:id,name'])
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->select('products.*')->selectRaw('COALESCE(stocks.quantity, 0) as stock')
            ->orderBy('products.name')->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Name', 'SKU', 'Barcode', 'Category', 'Brand', 'Cost', 'Price', 'Tax %', 'Stock', 'Alert Qty', 'Active']);
            foreach ($rows as $p) {
                fputcsv($out, [$p->name, $p->sku, $p->barcode, $p->category?->name, $p->brand?->name, $p->cost_price, $p->price, $p->tax_rate, $p->stock, $p->alert_quantity, $p->is_active ? 'Yes' : 'No']);
            }
            fclose($out);
        }, 'products-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv']);
    }

    protected function formData(): array
    {
        return [
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'brands' => Brand::orderBy('name')->get(['id', 'name']),
            'units' => \App\Models\Unit::orderBy('name')->get(['id', 'name', 'short_name']),
            'defaultTax' => (float) $this->setting('default_tax_rate', 0),
            'pharmacy' => $this->tenant()->isPharmacy(),
            'suppliers' => \App\Models\Supplier::orderBy('name')->get(['id', 'name', 'company']),
        ];
    }

    protected function validated(Request $request, ?Product $product = null): array
    {
        $tenantId = $this->tenant()->id;
        if (! $request->filled('sku')) {
            $request->merge(['sku' => 'SKU-'.strtoupper(Str::random(8))]);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'sku' => ['required', 'string', 'max:64', Rule::unique('products', 'sku')->where('tenant_id', $tenantId)->ignore($product?->id)],
            'barcode' => ['nullable', 'string', 'max:64'],
            'barcode_type' => ['required', 'in:CODE128,EAN13,UPC,CODE39'],
            'category_id' => ['nullable', Rule::exists('categories', 'id')->where('tenant_id', $tenantId)],
            'brand_id' => ['nullable', Rule::exists('brands', 'id')->where('tenant_id', $tenantId)],
            'unit_id' => ['nullable', Rule::exists('units', 'id')->where('tenant_id', $tenantId)],
            'cost_price' => ['required', 'numeric', 'min:0'],
            'price' => ['required', 'numeric', 'min:0'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'alert_quantity' => ['required', 'numeric', 'min:0'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'opening_stock' => ['nullable', 'numeric', 'min:0'],
            'opening_batch_no' => ['nullable', 'string', 'max:60'],
            'opening_exp_date' => ['nullable', 'date'],
            'potency' => ['nullable', 'string', 'max:30'],
            'form' => ['nullable', 'string', 'max:40'],
            'manufacturer' => ['nullable', 'string', 'max:191'],
            'pack_size' => ['nullable', 'numeric', 'min:0.001'],
            'loose_unit' => ['nullable', 'in:ml,tab,g,drop,pill'],
            'loose_price' => ['nullable', 'numeric', 'min:0'],
            'allow_loose' => ['boolean'],
            'reorder_quantity' => ['nullable', 'numeric', 'min:0'],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
        ]);

        unset($data['image'], $data['opening_stock'], $data['opening_batch_no'], $data['opening_exp_date']);
        $data['allow_loose'] = $request->boolean('allow_loose');
        $data['pack_size'] = $data['pack_size'] ?? 1;
        $data['loose_price'] = $data['loose_price'] ?? 0;
        $data['reorder_quantity'] = $data['reorder_quantity'] ?? 0;
        $data['barcode'] = $data['barcode'] ?: $data['sku'];
        $data['is_active'] = $request->boolean('is_active', true);
        // category purchase discount fills the cost when it is left at 0
        if ((float) ($data['cost_price'] ?? 0) <= 0 && ! empty($data['category_id'])) {
            $pct = (float) \App\Models\Category::whereKey($data['category_id'])->value('discount_percent');
            if ($pct > 0) {
                $data['cost_price'] = round((float) $data['price'] * (1 - $pct / 100), 2);
            }
        }

        return $data;
    }

    protected function storeImage(Request $request): ?string
    {
        if (! $request->hasFile('image')) {
            return null;
        }

        return $request->file('image')->store('products/'.$this->tenant()->id, 'public');
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Services\SaleService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PosController extends Controller
{
    public function index()
    {
        $pharmacy = $this->tenant()->isPharmacy();

        return Inertia::render('Pos/Index', [
            'categories' => Category::orderBy('name')->get(['id', 'name', 'discount_percent']),
            'customers' => Customer::orderBy('name')->limit(2000)->get(['id', 'name', 'phone', 'code', 'discount_percent']),
            'products' => $this->withBatch($this->productQuery()->limit(100)->get()),
            'pharmacy' => $pharmacy ? [
                'loose_sizes' => $this->setting('loose_sizes', []),
                'local_suppliers' => \App\Models\Supplier::orderByDesc('is_local')->orderBy('name')->get(['id', 'name', 'company', 'is_local']),
                'country' => $this->setting('whatsapp_country_code', '92'),
                'can_purchase' => auth()->user()->hasPermission('purchases.create'),
            ] : null,
        ]);
    }

    public function lookup(Request $request)
    {
        $q = trim((string) $request->query('q'));
        $query = $this->productQuery();

        if ($request->boolean('exact') && $q !== '') {
            $product = (clone $query)->where(fn ($w) => $w->where('barcode', $q)->orWhere('sku', $q))->first();

            return response()->json(['product' => $product ? $this->withBatch(collect([$product]))->first() : null]);
        }

        if ($q !== '') {
            $query->search($q);
        }
        if ($cat = $request->query('category')) {
            $query->where('products.category_id', $cat);
        }

        return response()->json(['products' => $this->withBatch($query->limit(100)->get())]);
    }

    public function store(Request $request, SaleService $sales)
    {
        $data = $request->validate([
            'customer_id' => ['nullable', 'integer'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.0001'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.mode' => ['nullable', 'in:pack,loose'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.discount_amount' => ['nullable', 'numeric', 'min:0'],
            'items.*.loose_qty' => ['nullable', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['required', 'in:cash,card,bank,mobile'],
            'paid_amount' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (! empty($data['customer_id'])) {
            abort_unless(Customer::whereKey($data['customer_id'])->exists(), 422);
        }

        $sale = $sales->create($data + ['branch_id' => $this->branchId(), 'channel' => 'pos']);
        $sale->load(['items.product:id,name,sku,potency', 'customer:id,name,phone,code,address', 'user:id,name', 'branch:id,name,address,phone']);
        $sale->setAttribute('customer_balance', \App\Models\Customer::ledgerBalance($sale->customer_id));
        \App\Services\WhatsApp\AutoSender::sale($sale);

        return response()->json(['sale' => $sale, 'whatsapp_auto' => (bool) ($sale->customer?->phone && $this->tenant()->setting('wa_auto_invoice', false) && \App\Services\WhatsApp\AutoSender::connected($this->tenant()))]);
    }

    protected function productQuery()
    {
        $branchId = $this->branchId();

        return Product::query()
            ->where('products.is_active', true)
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->select('products.id', 'products.name', 'products.sku', 'products.barcode', 'products.price', 'products.tax_rate', 'products.image', 'products.category_id',
                'products.potency', 'products.pack_size', 'products.loose_unit', 'products.loose_price', 'products.allow_loose', 'products.cost_price')
            ->selectRaw('COALESCE(stocks.quantity, 0) as stock')
            ->orderByRaw('CASE WHEN COALESCE(stocks.quantity, 0) > 0 THEN 0 ELSE 1 END')
            ->orderBy('products.name');
    }

    /** Pharmacy: the batch the next sale will take from (oldest batch first), shown at the counter. */
    protected function withBatch($products)
    {
        if (! $this->tenant()->isPharmacy() || $products->isEmpty()) {
            return $products;
        }
        $batches = \App\Models\ProductBatch::whereIn('product_id', $products->pluck('id'))->where('branch_id', $this->branchId())->where('quantity', '>', 0)
            ->get(['id', 'product_id', 'batch_no', 'exp_date', 'quantity', 'created_at'])
            ->sortBy(fn ($b) => [$b->created_at?->timestamp ?? 0, $b->exp_date ? $b->exp_date->timestamp : PHP_INT_MAX, $b->id])
            ->groupBy('product_id');

        return $products->map(function ($p) use ($batches) {
            $b = $batches->get($p->id)?->first();
            $p->setAttribute('batch', $b ? ['no' => $b->batch_no, 'exp' => $b->exp_date?->toDateString(), 'qty' => (float) $b->quantity, 'count' => $batches->get($p->id)->count()] : null);

            return $p;
        })->values();
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class StockController extends Controller
{
    public function index(Request $request)
    {
        $branchId = $this->branchId();
        $filters = $request->only(['search', 'category', 'stock']);

        $base = Product::query()
            ->where('products.is_active', true)
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId));

        $summary = (clone $base)->selectRaw('COUNT(*) as items, COALESCE(SUM(stocks.quantity),0) as units,
            COALESCE(SUM(stocks.quantity * products.cost_price),0) as cost_value,
            COALESCE(SUM(stocks.quantity * products.price),0) as retail_value,
            SUM(CASE WHEN COALESCE(stocks.quantity,0) <= products.alert_quantity THEN 1 ELSE 0 END) as low,
            SUM(CASE WHEN COALESCE(stocks.quantity,0) <= 0 THEN 1 ELSE 0 END) as out_of_stock')->first();

        $rows = (clone $base)
            ->with(['category:id,name', 'unit:id,short_name'])
            ->select('products.id', 'products.name', 'products.sku', 'products.category_id', 'products.unit_id', 'products.cost_price', 'products.price', 'products.alert_quantity')
            ->selectRaw('COALESCE(stocks.quantity,0) as quantity')
            ->search($filters['search'] ?? null)
            ->when($filters['category'] ?? null, fn ($q, $v) => $q->where('products.category_id', $v))
            ->when(($filters['stock'] ?? null) === 'low', fn ($q) => $q->whereRaw('COALESCE(stocks.quantity,0) <= products.alert_quantity'))
            ->when(($filters['stock'] ?? null) === 'out', fn ($q) => $q->whereRaw('COALESCE(stocks.quantity,0) <= 0'))
            ->orderBy('products.name')
            ->paginate(25)->withQueryString();

        // Quantity of each listed product in every branch (for the multi-branch view)
        $byBranch = DB::table('stocks')->where('tenant_id', $this->tenant()->id)
            ->whereIn('product_id', collect($rows->items())->pluck('id'))
            ->get(['product_id', 'branch_id', 'quantity'])
            ->groupBy('product_id')
            ->map(fn ($g) => $g->pluck('quantity', 'branch_id'));

        return Inertia::render('Stock/Index', [
            'rows' => $rows,
            'summary' => $summary,
            'byBranch' => $byBranch,
            'filters' => $filters,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function movements(Request $request)
    {
        $filters = $request->only(['type', 'search', 'from', 'to']);
        $movements = StockMovement::with(['product:id,name,sku', 'user:id,name'])
            ->where('branch_id', $this->branchId())
            ->when($filters['type'] ?? null, fn ($q, $v) => $q->where('type', $v))
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w
                ->where('reference', 'like', "%{$v}%")
                ->orWhereHas('product', fn ($p) => $p->where('name', 'like', "%{$v}%")->orWhere('sku', 'like', "%{$v}%"))))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '<=', $v))
            ->latest('id')
            ->paginate(30)->withQueryString();

        return Inertia::render('Stock/Movements', ['movements' => $movements, 'filters' => $filters]);
    }
}

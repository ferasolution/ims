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

    /**
     * Quick stock count: type the quantity in hand straight on Stock levels. The difference is saved
     * as a stock count correction adjustment, so history and the activity log stay complete.
     */
    public function quickSet(Request $request, \App\Services\StockService $stock)
    {
        $tid = $this->tenant()->id;
        abort_unless($this->tenant()->setting('stock_quick_edit', false), 403, 'Quick stock edit is switched off.');
        abort_unless($request->user()->isOwner(), 403, 'Only the owner can edit stock here.');
        $data = $request->validate([
            'product_id' => ['required', \Illuminate\Validation\Rule::exists('products', 'id')->where('tenant_id', $tid)],
            'branch_id' => ['required', \Illuminate\Validation\Rule::exists('branches', 'id')->where('tenant_id', $tid)],
            'quantity' => ['required', 'numeric', 'min:0', 'max:9999999'],
        ]);
        $current = (float) DB::table('stocks')->where('tenant_id', $tid)->where('product_id', $data['product_id'])->where('branch_id', $data['branch_id'])->value('quantity');
        $diff = round((float) $data['quantity'] - $current, 4);
        if (abs($diff) < 0.0001) {
            return response()->json(['quantity' => $current, 'changed' => false]);
        }
        DB::transaction(function () use ($data, $diff, $current, $stock) {
            $adj = \App\Models\Adjustment::create([
                'branch_id' => $data['branch_id'], 'user_id' => auth()->id(),
                'reference' => \App\Services\DocumentNumber::next(\App\Models\Adjustment::class, 'reference', 'ADJ'),
                'adjustment_date' => now()->toDateString(), 'reason' => 'count_correction', 'notes' => 'Quick count on Stock levels',
            ]);
            $adj->items()->create(['product_id' => $data['product_id'], 'type' => $diff > 0 ? 'add' : 'subtract', 'quantity' => abs($diff)]);
            $stock->move($data['product_id'], $data['branch_id'], $diff, 'adjustment', $adj->reference, $adj, 'Stock count correction');
            $name = \App\Models\Product::whereKey($data['product_id'])->value('name');
            \App\Models\AuditLog::record('stock.adjustment', $adj, "Quick count {$adj->reference}: {$name} {$current} -> {$data['quantity']}");
        });

        return response()->json(['quantity' => (float) $data['quantity'], 'changed' => true]);
    }

    /** Owner switches the quick stock edit on (while counting stock) or off (normal use). */
    public function toggleQuickEdit()
    {
        abort_unless(auth()->user()->isOwner(), 403, 'Only the owner can switch quick stock edit.');
        $t = $this->tenant();
        $on = ! $t->setting('stock_quick_edit', false);
        $t->settings = array_merge($t->settings ?? [], ['stock_quick_edit' => $on]);
        $t->save();
        \App\Models\AuditLog::record('settings.stock', null, 'Quick stock edit '.($on ? 'switched on' : 'switched off'));

        return back()->with('success', $on ? 'Quick stock edit is on. Type quantities straight in the table.' : 'Quick stock edit is off.');
    }
}

<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Supplier;
use Inertia\Inertia;

/**
 * Products at or below their reorder level, grouped by supplier with a ready WhatsApp order message.
 */
class ReorderController extends Controller
{
    public function index()
    {
        $branchId = $this->branchId();
        $rows = Product::query()->where('products.is_active', true)
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->whereRaw('COALESCE(stocks.quantity,0) <= products.alert_quantity')
            // only items this shop actually keeps (stocked before, or a reorder quantity is set), not the whole catalogue
            ->where(fn ($q) => $q->whereNotNull('stocks.id')->orWhere('products.reorder_quantity', '>', 0))
            ->select('products.id', 'products.name', 'products.potency', 'products.sku', 'products.alert_quantity', 'products.reorder_quantity', 'products.cost_price', 'products.supplier_id', 'products.unit_id')
            ->selectRaw('COALESCE(stocks.quantity,0) as stock')
            ->with('unit:id,short_name')
            ->orderBy('products.name')->get()
            ->map(function ($p) {
                $suggest = $p->reorder_quantity > 0 ? $p->reorder_quantity : max(1, $p->alert_quantity * 2 - $p->stock);

                return $p->toArray() + ['suggest' => round(max($suggest, $p->alert_quantity - $p->stock), 2)];
            });

        $suppliers = Supplier::whereIn('id', $rows->pluck('supplier_id')->filter()->unique())->get(['id', 'name', 'company', 'phone'])->keyBy('id');
        $groups = $rows->groupBy(fn ($r) => $r['supplier_id'] ?: 0)->map(fn ($items, $sid) => [
            'supplier' => $sid ? $suppliers[$sid] ?? null : null,
            'items' => $items->values(),
            'value' => round($items->sum(fn ($i) => $i['suggest'] * $i['cost_price']), 2),
        ])->values();

        return Inertia::render('Pharmacy/Reorder', [
            'groups' => $groups,
            'shop' => ['name' => $this->tenant()->name, 'phone' => $this->tenant()->phone, 'country' => $this->setting('whatsapp_country_code', '92')],
        ]);
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class SaleReturnController extends Controller
{
    public function index(Request $request)
    {
        $returns = SaleReturn::with(['sale:id,invoice_no,customer_id', 'sale.customer:id,name', 'user:id,name'])
            ->withCount('items')
            ->where('branch_id', $this->branchId())
            ->when($request->query('search'), fn ($q, $v) => $q->where('reference', 'like', "%{$v}%"))
            ->latest('id')->paginate(20)->withQueryString();

        return Inertia::render('Returns/Index', ['returns' => $returns, 'filters' => $request->only('search')]);
    }

    public function create(Sale $sale)
    {
        $sale->load(['items.product:id,name,sku', 'customer:id,name', 'branch:id,name']);

        return Inertia::render('Returns/Create', ['sale' => $sale]);
    }

    public function store(Request $request, Sale $sale, StockService $stock)
    {
        $data = $request->validate([
            'items' => ['required', 'array'],
            'items.*.sale_item_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0'],
            'refund_method' => ['required', 'in:cash,card,bank,store_credit'],
            'reason' => ['nullable', 'string', 'max:191'],
        ]);

        $lines = collect($data['items'])->filter(fn ($i) => $i['quantity'] > 0);
        if ($lines->isEmpty()) {
            throw ValidationException::withMessages(['items' => 'Enter a quantity for at least one item.']);
        }

        $return = DB::transaction(function () use ($sale, $lines, $data, $stock) {
            $items = SaleItem::where('sale_id', $sale->id)->whereIn('id', $lines->pluck('sale_item_id'))->lockForUpdate()->get()->keyBy('id');

            $return = SaleReturn::create([
                'sale_id' => $sale->id,
                'branch_id' => $sale->branch_id,
                'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(SaleReturn::class, 'reference', 'RET'),
                'return_date' => now()->toDateString(),
                'refund_method' => $data['refund_method'],
                'reason' => $data['reason'] ?? null,
                'total' => 0,
            ]);

            $total = 0;
            foreach ($lines as $line) {
                $item = $items->get($line['sale_item_id']);
                if (! $item) {
                    throw ValidationException::withMessages(['items' => 'Invalid item for this sale.']);
                }
                $available = $item->quantity - $item->returned_quantity;
                if ($line['quantity'] > $available) {
                    throw ValidationException::withMessages(['items' => "You can return at most {$available} of this item."]);
                }
                // what the customer actually paid per unit (after line discount, incl. tax; works for loose lines too)
                $unit = $item->quantity > 0 ? round(($item->subtotal + $item->tax_amount) / $item->quantity, 2) : 0;
                $sub = round($unit * $line['quantity'], 2);
                $total += $sub;

                $return->items()->create([
                    'sale_item_id' => $item->id, 'product_id' => $item->product_id,
                    'quantity' => $line['quantity'], 'unit_price' => $unit, 'subtotal' => $sub,
                ]);
                $item->increment('returned_quantity', $line['quantity']);
                $back = collect($item->batch_info ?? [])->first();
                $stock->move($item->product_id, $sale->branch_id, $line['quantity'], 'sale_return', $return->reference, $return,
                    batches: $back ? [['batch_no' => $back['batch_no'], 'mfg_date' => $back['mfg_date'] ?? null, 'exp_date' => $back['exp_date'] ?? null, 'qty' => $line['quantity']]] : []);
            }

            $return->update(['total' => $total]);
            if ($data['refund_method'] !== 'store_credit') {
                app(\App\Services\AccountService::class)->pay($data['refund_method'], (float) $total, 'refund', $return->reference, $return, $sale->branch_id, 'Refund for '.$sale->invoice_no);
            }
            \App\Models\AuditLog::record('sale.return', $return, "Return {$return->reference} on {$sale->invoice_no}", ['total' => $total]);

            $remaining = SaleItem::where('sale_id', $sale->id)->selectRaw('SUM(quantity - returned_quantity) as r')->value('r');
            $sale->update(['status' => $remaining > 0 ? 'partially_returned' : 'returned']);

            return $return;
        });

        return redirect()->route('sales.show', $sale)->with('success', "Return {$return->reference} saved, stock added back.");
    }
}

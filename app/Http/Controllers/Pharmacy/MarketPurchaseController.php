<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Services\AccountService;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Medicine bought from the market on the spot: booked against a local supplier as a received purchase,
 * added to stock, then the counter can bill it straight away.
 */
class MarketPurchaseController extends Controller
{
    public function store(Request $request, StockService $stock, AccountService $accounts)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tid)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tid)],
            'supplier_name' => ['nullable', 'string', 'max:120'],
            'quantity' => ['required', 'numeric', 'min:0.01'],
            'unit_cost' => ['required', 'numeric', 'min:0'],
            'batch_no' => ['nullable', 'string', 'max:60'],
            'exp_date' => ['nullable', 'date'],
            'paid' => ['boolean'],
            'payment_method' => ['nullable', 'in:cash,bank,mobile'],
        ]);

        $purchase = DB::transaction(function () use ($data, $stock, $accounts) {
            $supplier = ! empty($data['supplier_id']) ? Supplier::find($data['supplier_id'])
                : (Supplier::where('is_local', true)->orderBy('id')->first() && empty($data['supplier_name'])
                    ? Supplier::where('is_local', true)->orderBy('id')->first()
                    : Supplier::firstOrCreate(['name' => ($data['supplier_name'] ?? null) ?: 'Local Market'], ['is_local' => true, 'company' => ($data['supplier_name'] ?? null) ?: 'Local Market']));
            $total = round($data['quantity'] * $data['unit_cost'], 2);
            $paid = ($data['paid'] ?? false) ? $total : 0; // unpaid unless ticked: goes to the supplier balance
            $purchase = Purchase::create([
                'branch_id' => $this->branchId(), 'supplier_id' => $supplier->id, 'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(Purchase::class, 'reference', 'MKT'),
                'purchase_date' => now()->toDateString(), 'status' => 'received', 'is_market' => true,
                'subtotal' => $total, 'grand_total' => $total, 'paid_amount' => $paid,
                'payment_status' => $paid >= $total ? 'paid' : 'unpaid', 'received_at' => now(), 'notes' => 'Market purchase from POS',
            ]);
            $purchase->items()->create(['product_id' => $data['product_id'], 'batch_no' => $data['batch_no'] ?? null, 'exp_date' => $data['exp_date'] ?? null,
                'quantity' => $data['quantity'], 'unit_cost' => $data['unit_cost'], 'subtotal' => $total]);
            $stock->move((int) $data['product_id'], $this->branchId(), (float) $data['quantity'], 'purchase', $purchase->reference, $purchase,
                batches: [['batch_no' => $data['batch_no'] ?? 'MARKET', 'exp_date' => $data['exp_date'] ?? null, 'qty' => $data['quantity'], 'cost' => $data['unit_cost']]]);
            if ($paid > 0) {
                Payment::create(['payable_type' => Purchase::class, 'payable_id' => $purchase->id, 'user_id' => auth()->id(), 'amount' => $paid, 'method' => $data['payment_method'] ?? 'cash', 'paid_on' => now()->toDateString()]);
                $accounts->pay($data['payment_method'] ?? 'cash', $paid, 'purchase_payment', $purchase->reference, $purchase, $this->branchId(), 'Market purchase');
            }

            return $purchase;
        });

        $product = Product::query()
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $this->branchId()))
            ->select('products.*')->selectRaw('COALESCE(stocks.quantity, 0) as stock')->where('products.id', $data['product_id'])->first();

        return response()->json(['purchase' => $purchase->reference, 'product' => $product]);
    }
}

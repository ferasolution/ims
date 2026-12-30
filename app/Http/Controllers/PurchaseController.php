<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class PurchaseController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->only(['search', 'status', 'payment_status', 'supplier']);
        $purchases = Purchase::with(['supplier:id,name,company'])
            ->withCount('items')
            ->where('branch_id', $this->branchId())
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where('reference', 'like', "%{$v}%"))
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($filters['payment_status'] ?? null, fn ($q, $v) => $q->where('payment_status', $v))
            ->when($filters['supplier'] ?? null, fn ($q, $v) => $q->where('supplier_id', $v))
            ->latest('purchase_date')->latest('id')
            ->paginate(20)->withQueryString();

        return Inertia::render('Purchases/Index', [
            'purchases' => $purchases,
            'filters' => $filters,
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function create()
    {
        return Inertia::render('Purchases/Form', [
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'company']),
            'nextReference' => DocumentNumber::next(Purchase::class, 'reference', $this->setting('purchase_prefix', 'PO')),
        ]);
    }

    public function store(Request $request, StockService $stock)
    {
        $tenantId = $this->tenant()->id;
        $data = $request->validate([
            'supplier_id' => ['required', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'purchase_date' => ['required', 'date'],
            'status' => ['required', 'in:ordered,received'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'items.*.batch_no' => ['nullable', 'string', 'max:60'],
            'items.*.mfg_date' => ['nullable', 'date'],
            'items.*.exp_date' => ['nullable', 'date'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'shipping' => ['nullable', 'numeric', 'min:0'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'in:cash,card,bank,check,mobile'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $purchase = DB::transaction(function () use ($data, $stock) {
            $products = Product::whereIn('id', collect($data['items'])->pluck('product_id'))->get()->keyBy('id');
            $lines = [];
            $subtotal = $tax = 0;
            foreach ($data['items'] as $item) {
                $p = $products[$item['product_id']];
                $lineSub = round($item['quantity'] * $item['unit_cost'], 2);
                $lineTax = 0; // purchase prices are entered tax-inclusive
                $subtotal += $lineSub;
                $lines[] = ['product_id' => $p->id, 'quantity' => $item['quantity'], 'unit_cost' => $item['unit_cost'], 'tax_rate' => 0, 'tax_amount' => $lineTax, 'subtotal' => $lineSub,
                    'batch_no' => $item['batch_no'] ?? null, 'mfg_date' => $item['mfg_date'] ?? null, 'exp_date' => $item['exp_date'] ?? null];
            }
            $discount = (float) ($data['discount'] ?? 0);
            $shipping = (float) ($data['shipping'] ?? 0);
            $grand = round($subtotal + $tax - $discount + $shipping, 2);
            $paid = min((float) ($data['paid_amount'] ?? 0), $grand);

            $purchase = Purchase::create([
                'branch_id' => $this->branchId(),
                'supplier_id' => $data['supplier_id'],
                'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(Purchase::class, 'reference', $this->setting('purchase_prefix', 'PO')),
                'purchase_date' => $data['purchase_date'],
                'status' => 'ordered',
                'subtotal' => $subtotal,
                'tax_total' => $tax,
                'discount' => $discount,
                'shipping' => $shipping,
                'grand_total' => $grand,
                'paid_amount' => $paid,
                'payment_status' => $paid >= $grand ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'),
                'notes' => $data['notes'] ?? null,
            ]);
            $purchase->items()->createMany($lines);

            if ($paid > 0) {
                Payment::create([
                    'payable_type' => Purchase::class, 'payable_id' => $purchase->id, 'user_id' => auth()->id(),
                    'amount' => $paid, 'method' => $data['payment_method'] ?? 'cash', 'paid_on' => $data['purchase_date'],
                ]);
                app(\App\Services\AccountService::class)->pay($data['payment_method'] ?? 'cash', $paid, 'purchase_payment', $purchase->reference, $purchase, $purchase->branch_id, 'Paid to supplier');
            }

            if ($data['status'] === 'received') {
                $this->receiveStock($purchase, $stock);
            }

            return $purchase;
        });

        return redirect()->route('purchases.show', $purchase)->with('success', "Purchase {$purchase->reference} saved.");
    }

    public function show(Purchase $purchase)
    {
        $this->guardBranch($purchase->branch_id);
        $purchase->load(['items.product:id,name,sku', 'supplier', 'branch:id,name,address,phone', 'user:id,name', 'payments.user:id,name']);

        $owner = $this->tenant()->isPharmacy() && auth()->user()->isOwner();

        return Inertia::render('Purchases/Show', ['purchase' => $purchase,
            'suppliers' => $owner ? Supplier::orderBy('name')->get(['id', 'name', 'company']) : []]);
    }

    public function receive(Purchase $purchase, StockService $stock)
    {
        $this->guardBranch($purchase->branch_id);
        if ($purchase->status === 'received') {
            return back()->with('error', 'This purchase was already received.');
        }
        DB::transaction(fn () => $this->receiveStock($purchase, $stock));

        return back()->with('success', 'Goods received, stock updated.');
    }

    public function addPayment(Request $request, Purchase $purchase)
    {
        $this->guardBranch($purchase->branch_id);
        $due = round($purchase->grand_total - $purchase->paid_amount, 2);
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01', 'max:'.max($due, 0.01)],
            'method' => ['required', 'in:cash,card,bank,check,mobile'],
            'paid_on' => ['required', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        if ($due <= 0) {
            throw ValidationException::withMessages(['amount' => 'This purchase is already fully paid.']);
        }

        DB::transaction(function () use ($purchase, $data) {
            $purchase->payments()->create($data + ['tenant_id' => $purchase->tenant_id, 'user_id' => auth()->id()]);
            $paid = round($purchase->paid_amount + $data['amount'], 2);
            $purchase->update(['paid_amount' => $paid, 'payment_status' => $paid >= $purchase->grand_total ? 'paid' : 'partial']);
            app(\App\Services\AccountService::class)->pay($data['method'], (float) $data['amount'], 'purchase_payment', $purchase->reference, $purchase, $purchase->branch_id, 'Supplier payment', $data['paid_on']);
        });

        return back()->with('success', 'Payment recorded.');
    }

    public function destroy(Purchase $purchase)
    {
        $this->guardBranch($purchase->branch_id);
        if ($purchase->status === 'received') {
            return back()->with('error', 'Received purchases cannot be deleted. Use a stock adjustment instead.');
        }
        $purchase->payments()->delete();
        $purchase->delete();

        return redirect()->route('purchases.index')->with('success', 'Purchase order deleted.');
    }

    protected function receiveStock(Purchase $purchase, StockService $stock): void
    {
        foreach ($purchase->items()->get() as $item) {
            $stock->move($item->product_id, $purchase->branch_id, $item->quantity, 'purchase', $purchase->reference, $purchase,
                batches: [['batch_no' => $item->batch_no ?: 'NO-BATCH', 'mfg_date' => $item->mfg_date, 'exp_date' => $item->exp_date, 'qty' => $item->quantity, 'cost' => $item->unit_cost, 'purchase_id' => $purchase->id]]);
            Product::whereKey($item->product_id)->update(['cost_price' => $item->unit_cost]);
        }
        $purchase->update(['status' => 'received', 'received_at' => now()]);
    }

    protected function guardBranch($branchId): void
    {
        abort_unless((int) $branchId === (int) $this->branchId() || auth()->user()->canAccessAllBranches(), 403);
    }
}

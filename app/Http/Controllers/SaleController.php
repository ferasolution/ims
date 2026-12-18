<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Sale;
use App\Services\SaleService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class SaleController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->only(['search', 'payment_status', 'channel', 'from', 'to']);
        $base = Sale::where('branch_id', $this->branchId())
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('invoice_no', 'like', "%{$v}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$v}%"))))
            ->when($filters['payment_status'] ?? null, fn ($q, $v) => $q->where('payment_status', $v))
            ->when($filters['channel'] ?? null, fn ($q, $v) => $q->where('channel', $v))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('sale_date', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('sale_date', '<=', $v));

        $totals = (clone $base)->selectRaw('COUNT(*) as count, COALESCE(SUM(grand_total),0) as total, COALESCE(SUM(paid_amount),0) as paid')->first();

        $sales = (clone $base)->with(['customer:id,name', 'user:id,name'])->withCount('items')
            ->latest('sale_date')->latest('id')
            ->paginate(20)->withQueryString();

        return Inertia::render('Sales/Index', ['sales' => $sales, 'filters' => $filters, 'totals' => $totals]);
    }

    public function create()
    {
        return Inertia::render('Sales/Form', [
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'company', 'email']),
        ]);
    }

    public function store(Request $request, SaleService $sales)
    {
        $tenantId = $this->tenant()->id;
        $data = $request->validate([
            'customer_id' => ['required', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'sale_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:sale_date'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['required', 'in:cash,card,bank,check,mobile'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $saleDate = \Illuminate\Support\Carbon::parse($data['sale_date'])->setTimeFrom(now());
        $sale = $sales->create(array_merge($data, [
            'branch_id' => $this->branchId(),
            'channel' => 'invoice',
            'sale_date' => $saleDate,
            'paid_amount' => (float) ($data['paid_amount'] ?? 0),
        ]));

        return redirect()->route('sales.show', $sale)->with('success', "Invoice {$sale->invoice_no} created.");
    }

    public function show(Sale $sale)
    {
        $this->guardBranch($sale->branch_id);
        $sale->load(['items.product:id,name,sku,potency', 'customer', 'branch:id,name,address,phone,email', 'user:id,name', 'payments.user:id,name', 'returns.items.product:id,name', 'doctor:id,name']);

        $sale->setAttribute('customer_balance', \App\Models\Customer::ledgerBalance($sale->customer_id));

        return Inertia::render('Sales/Show', ['sale' => $sale]);
    }

    public function receipt(Sale $sale)
    {
        $this->guardBranch($sale->branch_id);
        $sale->load(['items.product:id,name,sku,potency', 'customer:id,name,phone,code,address', 'branch:id,name,address,phone', 'user:id,name']);

        $sale->setAttribute('customer_balance', \App\Models\Customer::ledgerBalance($sale->customer_id));

        return Inertia::render('Sales/Receipt', ['sale' => $sale]);
    }

    public function addPayment(Request $request, Sale $sale)
    {
        $this->guardBranch($sale->branch_id);
        $due = round($sale->grand_total - $sale->paid_amount, 2);
        if ($due <= 0) {
            throw ValidationException::withMessages(['amount' => 'This invoice is already fully paid.']);
        }
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01', 'max:'.$due],
            'method' => ['required', 'in:cash,card,bank,check,mobile'],
            'paid_on' => ['required', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);

        DB::transaction(function () use ($sale, $data) {
            $sale->payments()->create($data + ['tenant_id' => $sale->tenant_id, 'user_id' => auth()->id()]);
            $paid = round($sale->paid_amount + $data['amount'], 2);
            $sale->update(['paid_amount' => $paid, 'payment_status' => $paid >= $sale->grand_total ? 'paid' : 'partial']);
            app(\App\Services\AccountService::class)->receive($data['method'], (float) $data['amount'], 'receipt', $sale->invoice_no, $sale, $sale->branch_id, 'Payment received', $data['paid_on']);
            \App\Models\AuditLog::record('sale.payment', $sale, "Payment {$data['amount']} on {$sale->invoice_no}", $data);
        });

        return back()->with('success', 'Payment recorded.');
    }

    protected function guardBranch($branchId): void
    {
        abort_unless((int) $branchId === (int) $this->branchId() || auth()->user()->canAccessAllBranches(), 403);
    }
}

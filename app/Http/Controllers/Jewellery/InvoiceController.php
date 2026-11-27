<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\AuditLog;
use App\Models\JwInvoice;
use App\Models\LedgerEntry;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class InvoiceController extends JewelleryController
{
    public function index(Request $request)
    {
        $filters = $request->only(['search', 'payment_status', 'from', 'to']);
        $base = JwInvoice::query()
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('invoice_no', 'like', "%{$v}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$v}%")->orWhere('phone', 'like', "%{$v}%"))))
            ->when($filters['payment_status'] ?? null, fn ($q, $v) => $q->where('payment_status', $v))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('invoice_date', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('invoice_date', '<=', $v));

        $totals = (clone $base)->selectRaw('COUNT(*) as count, COALESCE(SUM(grand_total),0) as total, COALESCE(SUM(old_gold_credit),0) as old_gold, COALESCE(SUM(balance),0) as balance')->first();
        $invoices = (clone $base)->with(['customer:id,name,phone', 'user:id,name'])->withCount('items')
            ->latest('invoice_date')->latest('id')->paginate(20)->withQueryString();

        return Inertia::render('Jewellery/Invoices/Index', ['invoices' => $invoices, 'filters' => $filters, 'totals' => $totals]);
    }

    public function show(JwInvoice $invoice)
    {
        $invoice->load(['items.item:id,photos', 'customer', 'user:id,name', 'branch', 'oldGold', 'payments.user:id,name']);

        return Inertia::render('Jewellery/Invoices/Show', [
            'invoice' => $invoice,
            'customerBalance' => $invoice->customer_id ? LedgerEntry::balance('customer', $invoice->customer_id) : null,
            'showCost' => $this->can('costs.view'),
        ]);
    }

    public function receipt(JwInvoice $invoice)
    {
        $invoice->load(['items', 'customer:id,name,phone', 'user:id,name', 'branch', 'oldGold', 'payments']);

        return Inertia::render('Jewellery/Invoices/Receipt', ['invoice' => $invoice]);
    }

    public function addPayment(Request $request, JwInvoice $invoice)
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'method' => ['required', 'in:cash,card,bank,cheque,mobile'],
            'paid_on' => ['required', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        $due = BigDecimal::of((string) $invoice->balance);
        if (BigDecimal::of((string) $data['amount'])->isGreaterThan($due)) {
            throw ValidationException::withMessages(['amount' => 'Amount is more than the balance due ('.$due.').']);
        }

        DB::transaction(function () use ($invoice, $data, $due) {
            $invoice->payments()->create($data + ['tenant_id' => $invoice->tenant_id, 'user_id' => auth()->id()]);
            $newBal = $due->minus((string) $data['amount']);
            $invoice->update([
                'paid_amount' => (string) BigDecimal::of((string) $invoice->paid_amount)->plus((string) $data['amount']),
                'balance' => (string) $newBal,
                'payment_status' => $newBal->isPositive() ? 'partial' : 'paid',
            ]);
            if ($invoice->customer_id) {
                LedgerEntry::create([
                    'party_type' => 'customer', 'party_id' => $invoice->customer_id, 'entry_date' => now(), 'type' => 'payment',
                    'reference' => $invoice->invoice_no, 'source_type' => JwInvoice::class, 'source_id' => $invoice->id,
                    'debit' => 0, 'credit' => $data['amount'], 'note' => 'Payment against invoice', 'user_id' => auth()->id(),
                ]);
            }
            AuditLog::record('invoice.payment', $invoice, "Payment {$data['amount']} on {$invoice->invoice_no}", $data);
        });

        return back()->with('success', 'Payment recorded.');
    }
}

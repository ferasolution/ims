<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\Supplier;
use App\Models\AuditLog;
use App\Services\AccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/** Customer and supplier ledgers with running balance and days outstanding. */
class StatementController extends Controller
{
    public function customer(int $id)
    {
        $c = Customer::findOrFail($id);
        $sales = Sale::where('customer_id', $id)->get(['id', 'invoice_no', 'sale_date', 'grand_total', 'paid_amount', 'payment_status']);
        $rows = collect();
        if ((float) $c->opening_balance != 0.0) {
            $ob = (float) $c->opening_balance;
            $rows->push(['date' => $c->created_at->copy()->startOfDay(), 'type' => 'Opening balance', 'ref' => null, 'id' => null, 'debit' => max(0, $ob), 'credit' => max(0, -$ob), 'days' => null, 'opening' => true]);
        }
        foreach (Payment::where('payable_type', Customer::class)->where('payable_id', $id)->get() as $p) {
            $rows->push(['date' => Carbon::parse($p->paid_on)->endOfDay(), 'type' => 'Received on account ('.$p->method.')', 'ref' => $p->note, 'id' => null, 'debit' => 0.0, 'credit' => (float) $p->amount, 'days' => null, 'pay_id' => $p->id]);
        }
        foreach ($sales as $s) {
            $rows->push(['date' => $s->sale_date, 'type' => 'Invoice', 'ref' => $s->invoice_no, 'id' => $s->id, 'debit' => (float) $s->grand_total, 'credit' => 0.0,
                'days' => $s->payment_status !== 'paid' ? (int) Carbon::parse($s->sale_date)->startOfDay()->diffInDays(now()->startOfDay()) : null]);
        }
        foreach (Payment::where('payable_type', Sale::class)->whereIn('payable_id', $sales->pluck('id'))->get() as $p) {
            $rows->push(['date' => Carbon::parse($p->paid_on)->endOfDay(), 'type' => 'Payment ('.$p->method.')', 'ref' => $sales->firstWhere('id', $p->payable_id)?->invoice_no, 'id' => $p->payable_id, 'debit' => 0.0, 'credit' => (float) $p->amount, 'days' => null, 'pay_id' => $p->id]);
        }
        foreach (SaleReturn::whereIn('sale_id', $sales->pluck('id'))->get() as $r) {
            $rows->push(['date' => Carbon::parse($r->return_date)->endOfDay(), 'type' => 'Return', 'ref' => $r->reference, 'id' => $r->sale_id, 'debit' => 0.0, 'credit' => (float) $r->total, 'days' => null]);
        }

        return $this->render('customer', $c->toArray(), $rows);
    }

    public function supplier(int $id)
    {
        $s = Supplier::findOrFail($id);
        $purchases = Purchase::where('supplier_id', $id)->get(['id', 'reference', 'purchase_date', 'grand_total', 'paid_amount', 'payment_status']);
        $rows = collect();
        if ((float) $s->opening_balance != 0.0) {
            $ob = (float) $s->opening_balance;
            $rows->push(['date' => $s->created_at->copy()->startOfDay(), 'type' => 'Opening balance', 'ref' => null, 'id' => null, 'debit' => max(0, -$ob), 'credit' => max(0, $ob), 'days' => null, 'opening' => true]);
        }
        foreach (Payment::where('payable_type', Supplier::class)->where('payable_id', $id)->get() as $pay) {
            $rows->push(['date' => Carbon::parse($pay->paid_on)->endOfDay(), 'type' => 'Paid on account ('.$pay->method.')', 'ref' => $pay->note, 'id' => null, 'debit' => (float) $pay->amount, 'credit' => 0.0, 'days' => null, 'pay_id' => $pay->id]);
        }
        foreach ($purchases as $p) {
            $rows->push(['date' => Carbon::parse($p->purchase_date), 'type' => 'Purchase', 'ref' => $p->reference, 'id' => $p->id, 'debit' => 0.0, 'credit' => (float) $p->grand_total,
                'days' => $p->payment_status !== 'paid' ? (int) Carbon::parse($p->purchase_date)->startOfDay()->diffInDays(now()->startOfDay()) : null]);
        }
        foreach (Payment::where('payable_type', Purchase::class)->whereIn('payable_id', $purchases->pluck('id'))->get() as $pay) {
            $rows->push(['date' => Carbon::parse($pay->paid_on)->endOfDay(), 'type' => 'Payment ('.$pay->method.')', 'ref' => $purchases->firstWhere('id', $pay->payable_id)?->reference, 'id' => $pay->payable_id, 'debit' => (float) $pay->amount, 'credit' => 0.0, 'days' => null, 'pay_id' => $pay->id]);
        }

        return $this->render('supplier', $s->toArray(), $rows);
    }

    protected function render(string $kind, array $party, $rows)
    {
        $run = 0.0;
        // running balance is worked out oldest first (opening balance leads) ...
        $sorted = $rows->sortBy(fn ($r) => [empty($r['opening']) ? 1 : 0, Carbon::parse($r['date'])->timestamp])->values()->map(function ($r) use (&$run, $kind) {
            // Customer: debit increases what they owe. Supplier: credit increases what we owe.
            $run = round($run + ($kind === 'customer' ? $r['debit'] - $r['credit'] : $r['credit'] - $r['debit']), 2);

            return array_merge($r, ['date' => Carbon::parse($r['date'])->toDateTimeString(), 'running' => $run]);
        });

        $accounts = \App\Models\Account::where('is_active', true)->orderBy('id')->get(['id', 'name', 'type']);

        // ... then shown newest first, so today's entries are on top (client asked, 31 Dec)
        return Inertia::render('Pharmacy/Statement', ['kind' => $kind, 'party' => $party, 'rows' => $sorted->reverse()->values(), 'balance' => $run,
            'oldest' => $sorted->whereNotNull('days')->max('days'), 'accounts' => $accounts]);
    }

    public function customerPay(Request $request, int $id, AccountService $accounts)
    {
        return $this->pay($request, 'customer', $id, $accounts);
    }

    public function supplierPay(Request $request, int $id, AccountService $accounts)
    {
        return $this->pay($request, 'supplier', $id, $accounts);
    }

    /** Payment against the account as a whole (pays down the opening balance and old bills). */
    protected function pay(Request $request, string $kind, int $id, AccountService $accounts)
    {
        abort_unless(in_array($kind, ['customer', 'supplier'], true), 404);
        $party = $kind === 'customer' ? Customer::findOrFail($id) : Supplier::findOrFail($id);
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'in:cash,bank,mobile,card,check'],
            'paid_on' => ['required', 'date', 'before_or_equal:today'],
            'account_id' => ['nullable', 'integer'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        DB::transaction(function () use ($party, $data, $kind, $accounts) {
            $p = Payment::create(['payable_type' => $party::class, 'payable_id' => $party->id, 'user_id' => auth()->id(), 'amount' => $data['amount'],
                'method' => $data['method'], 'paid_on' => $data['paid_on'], 'note' => $data['note'] ?? null]);
            $name = $party->company ?: $party->name;
            $kind === 'customer'
                ? $accounts->receive($data['method'], (float) $data['amount'], 'customer_payment', $name, $p, null, $data['note'] ?? "Received from {$name}", $data['paid_on'], $data['account_id'] ?? null)
                : $accounts->pay($data['method'], (float) $data['amount'], 'supplier_payment', $name, $p, null, $data['note'] ?? "Paid to {$name}", $data['paid_on'], $data['account_id'] ?? null);
            AuditLog::record("{$kind}.payment", $p, ($kind === 'customer' ? 'Received ' : 'Paid ').$data['amount']." on account: {$name}");
        });

        return back()->with('success', $kind === 'customer' ? 'Payment received.' : 'Payment to supplier saved.');
    }
}

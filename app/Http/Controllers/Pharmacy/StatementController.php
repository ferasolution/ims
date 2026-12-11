<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\Supplier;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

/** Customer and supplier ledgers with running balance and days outstanding. */
class StatementController extends Controller
{
    public function customer(int $id)
    {
        $c = Customer::findOrFail($id);
        $sales = Sale::where('customer_id', $id)->get(['id', 'invoice_no', 'sale_date', 'grand_total', 'paid_amount', 'payment_status']);
        $rows = collect();
        foreach ($sales as $s) {
            $rows->push(['date' => $s->sale_date, 'type' => 'Invoice', 'ref' => $s->invoice_no, 'id' => $s->id, 'debit' => (float) $s->grand_total, 'credit' => 0.0,
                'days' => $s->payment_status !== 'paid' ? (int) Carbon::parse($s->sale_date)->startOfDay()->diffInDays(now()->startOfDay()) : null]);
        }
        foreach (Payment::where('payable_type', Sale::class)->whereIn('payable_id', $sales->pluck('id'))->get() as $p) {
            $rows->push(['date' => Carbon::parse($p->paid_on)->endOfDay(), 'type' => 'Payment ('.$p->method.')', 'ref' => $sales->firstWhere('id', $p->payable_id)?->invoice_no, 'id' => $p->payable_id, 'debit' => 0.0, 'credit' => (float) $p->amount, 'days' => null]);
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
        foreach ($purchases as $p) {
            $rows->push(['date' => Carbon::parse($p->purchase_date), 'type' => 'Purchase', 'ref' => $p->reference, 'id' => $p->id, 'debit' => 0.0, 'credit' => (float) $p->grand_total,
                'days' => $p->payment_status !== 'paid' ? (int) Carbon::parse($p->purchase_date)->startOfDay()->diffInDays(now()->startOfDay()) : null]);
        }
        foreach (Payment::where('payable_type', Purchase::class)->whereIn('payable_id', $purchases->pluck('id'))->get() as $pay) {
            $rows->push(['date' => Carbon::parse($pay->paid_on)->endOfDay(), 'type' => 'Payment ('.$pay->method.')', 'ref' => $purchases->firstWhere('id', $pay->payable_id)?->reference, 'id' => $pay->payable_id, 'debit' => (float) $pay->amount, 'credit' => 0.0, 'days' => null]);
        }

        return $this->render('supplier', $s->toArray(), $rows);
    }

    protected function render(string $kind, array $party, $rows)
    {
        $run = 0.0;
        $sorted = $rows->sortBy(fn ($r) => Carbon::parse($r['date'])->timestamp)->values()->map(function ($r) use (&$run, $kind) {
            // Customer: debit increases what they owe. Supplier: credit increases what we owe.
            $run = round($run + ($kind === 'customer' ? $r['debit'] - $r['credit'] : $r['credit'] - $r['debit']), 2);

            return array_merge($r, ['date' => Carbon::parse($r['date'])->toDateTimeString(), 'running' => $run]);
        });

        return Inertia::render('Pharmacy/Statement', ['kind' => $kind, 'party' => $party, 'rows' => $sorted->reverse()->values(), 'balance' => $run,
            'oldest' => $sorted->whereNotNull('days')->max('days')]);
    }
}

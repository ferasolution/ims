<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\JwInvoice;
use App\Models\LedgerEntry;
use App\Models\OldGold;
use App\Models\Payment;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Inertia\Inertia;

class LedgerController extends JewelleryController
{
    public function show(int $id)
    {
        $customer = Customer::findOrFail($id);
        $entries = LedgerEntry::with('user:id,name')->where('party_type', 'customer')->where('party_id', $id)
            ->orderBy('entry_date')->orderBy('id')->get();
        $run = BigDecimal::zero();
        $rows = $entries->map(function ($e) use (&$run) {
            $run = $run->plus((string) $e->debit)->minus((string) $e->credit);

            return $e->toArray() + ['running' => (string) $run];
        })->reverse()->values();

        return Inertia::render('Jewellery/Ledger', [
            'customer' => $customer,
            'rows' => $rows,
            'balance' => (string) $run,
            'invoices' => JwInvoice::where('customer_id', $id)->latest('invoice_date')->limit(50)->get(['id', 'invoice_no', 'invoice_date', 'grand_total', 'balance', 'payment_status']),
            'oldGold' => OldGold::where('customer_id', $id)->latest('received_at')->limit(50)->get(['id', 'reference', 'received_at', 'type', 'fine_gold_weight', 'final_amount']),
        ]);
    }

    public function receipt(Request $request, int $id)
    {
        $customer = Customer::findOrFail($id);
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'method' => ['required', 'in:cash,card,bank,cheque,mobile'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        $p = Payment::create(['payable_type' => Customer::class, 'payable_id' => $customer->id, 'user_id' => auth()->id(), 'amount' => $data['amount'], 'method' => $data['method'], 'paid_on' => now()->toDateString(), 'note' => $data['note'] ?? 'Customer receipt']);
        LedgerEntry::create(['party_type' => 'customer', 'party_id' => $customer->id, 'entry_date' => now(), 'type' => 'payment', 'reference' => 'RCPT-'.$p->id, 'source_type' => Payment::class, 'source_id' => $p->id, 'debit' => 0, 'credit' => $data['amount'], 'note' => $data['note'] ?? 'Payment received on account', 'user_id' => auth()->id()]);
        AuditLog::record('customer.receipt', $customer, "Received {$data['amount']} from {$customer->name}", $data);

        return back()->with('success', 'Payment received and added to the ledger.');
    }
}

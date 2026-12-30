<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\AccountEntry;
use App\Models\AuditLog;
use App\Models\Drawing;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Owner-only undo for mistakes: a payment posted on the wrong method or by error, a market or regular
 * purchase the customer never took, a purchase booked to the wrong supplier, a drawing from the wrong
 * account, or a manual cash / bank entry. Every undo is written to the activity log.
 */
class CorrectionController extends Controller
{
    protected function owner(): void
    {
        abort_unless(auth()->user()?->isOwner(), 403, 'Only the owner can undo entries.');
    }

    /** Undo one payment (customer or supplier, on account or against a bill), cash/bank book included. */
    public function payment(Payment $payment)
    {
        $this->owner();
        $allowed = [\App\Models\Customer::class, \App\Models\Supplier::class, Sale::class, Purchase::class];
        abort_unless(in_array($payment->payable_type, $allowed, true), 404);

        DB::transaction(function () use ($payment) {
            $bill = in_array($payment->payable_type, [Sale::class, Purchase::class], true) ? $payment->payable_type::find($payment->payable_id) : null;
            // the cash/bank entry: on-account payments point at the payment, bill payments at the bill
            $entry = AccountEntry::where('source_type', Payment::class)->where('source_id', $payment->id)->first();
            if (! $entry && $bill) {
                $col = $payment->payable_type === Sale::class ? 'amount_in' : 'amount_out';
                $entry = AccountEntry::where('source_type', $payment->payable_type)->where('source_id', $bill->id)
                    ->where($col, $payment->amount)->orderByDesc('id')->first();
            }
            $entry?->delete();
            if ($bill) {
                $paid = max(0, round((float) $bill->paid_amount - (float) $payment->amount, 2));
                $bill->forceFill(['paid_amount' => $paid, 'payment_status' => $paid <= 0 ? 'unpaid' : ($paid >= (float) $bill->grand_total ? 'paid' : 'partial')]);
                $bill->saveQuietly();
            }
            AuditLog::record('correction.payment', $payment, 'Undid payment of '.$payment->amount.' ('.$payment->method.') dated '.$payment->paid_on);
            $payment->delete();
        });

        return back()->with('success', 'Payment removed. Balance and cash/bank book are updated.');
    }

    /** Cancel a received (or ordered) purchase: stock comes back out, payments and cash entries are removed. */
    public function cancelPurchase(Purchase $purchase, StockService $stock)
    {
        $this->owner();
        try {
            $this->doCancel($purchase, $stock);
        } catch (ValidationException) {
            return back()->with('error', 'Part of this stock is already sold, so the purchase cannot be cancelled. Use a sale return first, or a stock adjustment.');
        }

        return redirect()->route('purchases.index')->with('success', "Purchase {$purchase->reference} cancelled. Stock and supplier balance are back as before.");
    }

    protected function doCancel(Purchase $purchase, StockService $stock): void
    {
        DB::transaction(function () use ($purchase, $stock) {
            if ($purchase->status === 'received') {
                $moves = StockMovement::where('source_type', Purchase::class)->where('source_id', $purchase->id)->where('type', 'purchase')->get();
                foreach ($moves as $m) {
                    $added = $m->batches ?: [];
                    if (! $added) {
                        $stock->move($m->product_id, $m->branch_id, -(float) $m->quantity, 'purchase_cancel', $purchase->reference, $purchase, 'Purchase cancelled');

                        continue;
                    }
                    foreach ($added as $b) {
                        $batchId = $b['batch_id'] ?? \App\Models\ProductBatch::where('product_id', $m->product_id)->where('branch_id', $m->branch_id)
                            ->where('batch_no', $b['batch_no'] ?? '')->where('exp_date', $b['exp_date'] ?? null)->value('id');
                        $stock->move($m->product_id, $m->branch_id, -(float) $b['qty'], 'purchase_cancel', $purchase->reference, $purchase, 'Purchase cancelled',
                            fromBatchId: $batchId);
                    }
                }
            }
            foreach (Payment::where('payable_type', Purchase::class)->where('payable_id', $purchase->id)->get() as $p) {
                $p->delete();
            }
            AccountEntry::where('source_type', Purchase::class)->where('source_id', $purchase->id)->delete();
            AuditLog::record('correction.purchase', $purchase, "Cancelled purchase {$purchase->reference} of ".$purchase->grand_total);
            $purchase->items()->delete();
            $purchase->delete();
        });
    }

    /** Move a purchase to the right supplier. */
    public function purchaseSupplier(Request $request, Purchase $purchase)
    {
        $this->owner();
        $data = $request->validate(['supplier_id' => ['required', Rule::exists('suppliers', 'id')->where('tenant_id', $this->tenant()->id)]]);
        $old = $purchase->supplier?->company ?: $purchase->supplier?->name;
        $purchase->update(['supplier_id' => $data['supplier_id']]);
        $new = Supplier::find($data['supplier_id']);
        AuditLog::record('correction.purchase_supplier', $purchase, "Purchase {$purchase->reference}: supplier {$old} -> ".($new->company ?: $new->name));

        return back()->with('success', 'Supplier changed.');
    }

    /** Remove a partner drawing (taken from the wrong account or by mistake). */
    public function drawing(Drawing $drawing)
    {
        $this->owner();
        DB::transaction(function () use ($drawing) {
            AccountEntry::where('source_type', Drawing::class)->where('source_id', $drawing->id)->delete();
            AuditLog::record('correction.drawing', $drawing, 'Removed drawing of '.$drawing->amount.' ('.($drawing->partner?->name).')');
            $drawing->delete();
        });

        return back()->with('success', 'Drawing removed. Account balance is back as before.');
    }

    /** Save a new selling rate from the POS cart (company rates change). Needs product edit rights. */
    public function price(Request $request)
    {
        abort_unless(auth()->user()->hasPermission('products.edit'), 403, 'You cannot change product rates.');
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $this->tenant()->id)],
            'price' => ['required', 'numeric', 'min:0'],
            'mode' => ['nullable', 'in:pack,loose'],
        ]);
        $p = \App\Models\Product::findOrFail($data['product_id']);
        $col = ($data['mode'] ?? 'pack') === 'loose' ? 'loose_price' : 'price';
        $old = $p->{$col};
        $p->update([$col => round((float) $data['price'], 2)]);
        AuditLog::record('product.price', $p, "Rate {$p->name}: {$old} -> {$data['price']} (from POS)");

        return response()->json(['ok' => true, $col => (float) $p->{$col}]);
    }

    /** Remove a manual cash / bank entry (adjustment or transfer; a transfer removes both sides). */
    public function entry(AccountEntry $entry)
    {
        $this->owner();
        if (! in_array($entry->type, ['adjustment', 'transfer_in', 'transfer_out'], true)) {
            throw ValidationException::withMessages(['entry' => 'This entry comes from a bill or payment. Undo it from the ledger or the bill instead.']);
        }
        DB::transaction(function () use ($entry) {
            AuditLog::record('correction.account_entry', null, "Removed {$entry->type} {$entry->reference}: in {$entry->amount_in} out {$entry->amount_out}");
            if (str_starts_with($entry->type, 'transfer')) {
                AccountEntry::where('reference', $entry->reference)->whereIn('type', ['transfer_in', 'transfer_out'])->delete();
            } else {
                $entry->delete();
            }
        });

        return back()->with('success', 'Entry removed.');
    }
}

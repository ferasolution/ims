<?php

namespace App\Services\Jewellery;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\JwInvoice;
use App\Models\JwItem;
use App\Models\LedgerEntry;
use App\Models\MetalRate;
use App\Models\OldGold;
use App\Models\Payment;
use App\Services\DocumentNumber;
use App\Support\Jewellery\RateSheet;
use App\Support\Jewellery\Units;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Builds a jewellery invoice entirely on the server: prices every piece from its stored composition and the
 * chosen rate, values any old gold taken in exchange, applies store credit and split payments, then writes
 * the invoice, ledger entries, payments and audit trail in one transaction.
 */
class JewellerySaleService
{
    public function __construct(
        protected JewelleryContext $ctx,
        protected ItemPricer $pricer,
        protected OldGoldBuilder $oldGold,
    ) {}

    /** Resolve the rate sheet: a stored rate, or a manual 24K override (permission checked by caller). */
    public function sheetFor(?int $rateId, $manualSell = null, $manualBuy = null): array
    {
        $rate = $rateId ? MetalRate::find($rateId) : $this->ctx->currentRate();
        if (! $rate) {
            throw ValidationException::withMessages(['rate' => 'Enter today\'s gold rate before billing.']);
        }
        if ($manualSell !== null && $manualSell !== '') {
            $rate = $rate->replicate();
            $rate->id = null;
            $rate->gold24_sell_tola = $manualSell;
            if ($manualBuy !== null && $manualBuy !== '') {
                $rate->gold24_buy_tola = $manualBuy;
            }
            $rate->karat_rates = null; // derive every karat from the manual 24K rate
            $sheet = RateSheet::fromRate($rate, $this->ctx->settings());
            $sheet['manual'] = true;
            $sheet['based_on_rate_id'] = $rateId ?: $this->ctx->currentRate()?->id;

            return $sheet;
        }

        return RateSheet::fromRate($rate, $this->ctx->settings());
    }

    /**
     * Pure calculation (no writes). Used for the live quote and inside create().
     */
    public function quote(array $data, bool $canPrice, bool $canRate, bool $lock = false): array
    {
        $scale = $this->ctx->moneyScale();
        $money = fn ($v) => Units::dec($v)->toScale($scale, RoundingMode::HALF_UP);
        $sheet = $this->sheetFor($data['rate_id'] ?? null, $canRate ? ($data['manual_rate_sell'] ?? null) : null, $canRate ? ($data['manual_rate_buy'] ?? null) : null);
        $method = in_array($data['pricing_method'] ?? null, ['fine', 'karat', 'metals'], true) ? $data['pricing_method'] : $this->ctx->pricingMethod();

        $ids = collect($data['items'] ?? [])->pluck('id')->filter()->unique()->values();
        if ($ids->count() !== count($data['items'] ?? [])) {
            throw ValidationException::withMessages(['items' => 'Each piece can be added only once.']);
        }
        $query = JwItem::whereIn('id', $ids);
        if ($lock) {
            $query->lockForUpdate();
        }
        $items = $query->get()->keyBy('id');

        $lines = [];
        $itemsTotal = BigDecimal::zero();
        $costTotal = BigDecimal::zero();
        foreach ($data['items'] ?? [] as $row) {
            $item = $items->get($row['id']);
            if (! $item) {
                throw ValidationException::withMessages(['items' => 'A selected piece no longer exists.']);
            }
            if (! in_array($item->status, ['available', 'reserved'], true)) {
                throw ValidationException::withMessages(['items' => "{$item->item_code} is {$item->status} and cannot be sold."]);
            }
            $ov = $canPrice ? array_filter($row['overrides'] ?? [], fn ($v) => $v !== null && $v !== '') : [];
            $price = $this->pricer->price($item, $sheet, $method, $ov);
            if ($price['overridden'] || (float) ($ov['discount'] ?? 0) > 0) {
                if (trim((string) ($ov['reason'] ?? '')) === '' && $lock) {
                    throw ValidationException::withMessages(['items' => "Give a reason for the price change on {$item->item_code}."]);
                }
            }
            $itemsTotal = $itemsTotal->plus($price['line_total']);
            $costTotal = $costTotal->plus(Units::dec($item->purchase_cost));
            $lines[] = ['item' => $item, 'price' => $price, 'reason' => $ov['reason'] ?? null];
        }
        if (! $lines) {
            throw ValidationException::withMessages(['items' => 'Add at least one piece.']);
        }

        $discount = $canPrice ? $money($data['discount'] ?? 0) : BigDecimal::zero();
        if ($discount->isGreaterThan($itemsTotal)) {
            $discount = $itemsTotal;
        }
        $grand = $itemsTotal->minus($discount);

        $old = [];
        $oldTotal = BigDecimal::zero();
        foreach ($data['old_gold'] ?? [] as $og) {
            $built = $this->oldGold->build($og, $sheet, $canRate);
            $old[] = $built;
            $oldTotal = $oldTotal->plus($built['final_amount']);
        }

        $customerId = $data['customer_id'] ?? null;
        $creditAvailable = BigDecimal::zero();
        if ($customerId) {
            $bal = Units::dec(LedgerEntry::balance('customer', (int) $customerId));
            $creditAvailable = $bal->isNegative() ? $bal->negated() : BigDecimal::zero();
        }
        $creditUsed = $money($data['use_credit'] ?? 0);
        $maxCredit = $grand->minus($oldTotal);
        $maxCredit = $maxCredit->isNegative() ? BigDecimal::zero() : $maxCredit;
        $creditUsed = BigDecimal::min($creditUsed, $creditAvailable, $maxCredit);

        $payable = $grand->minus($oldTotal)->minus($creditUsed);

        $paidIn = BigDecimal::zero();
        $cashIn = BigDecimal::zero();
        $payments = [];
        foreach ($data['payments'] ?? [] as $p) {
            $amt = $money($p['amount'] ?? 0);
            if ($amt->isZero()) {
                continue;
            }
            if ($amt->isNegative()) {
                throw ValidationException::withMessages(['payments' => 'Payment amounts cannot be negative.']);
            }
            $method = in_array($p['method'] ?? 'cash', ['cash', 'card', 'bank', 'cheque', 'mobile'], true) ? $p['method'] : 'cash';
            $payments[] = ['method' => $method, 'amount' => $amt];
            $paidIn = $paidIn->plus($amt);
            if ($method === 'cash') {
                $cashIn = $cashIn->plus($amt);
            }
        }

        $change = BigDecimal::zero();
        $balance = BigDecimal::zero();
        $refundDue = BigDecimal::zero();
        if ($payable->isNegative()) {
            $refundDue = $payable->negated();
            if ($paidIn->isPositive()) {
                throw ValidationException::withMessages(['payments' => 'Old gold value covers the bill. No payment is needed.']);
            }
        } else {
            $over = $paidIn->minus($payable);
            if ($over->isPositive()) {
                if ($over->isGreaterThan($cashIn)) {
                    throw ValidationException::withMessages(['payments' => 'Card, bank and mobile payments cannot be more than the amount due.']);
                }
                $change = $over;
            } else {
                $balance = $over->negated();
            }
        }

        return [
            'sheet' => $sheet,
            'method' => $method,
            'lines' => $lines,
            'items_total' => $itemsTotal,
            'discount' => $discount,
            'grand_total' => $grand,
            'old_gold' => $old,
            'old_gold_total' => $oldTotal,
            'credit_available' => $creditAvailable,
            'credit_used' => $creditUsed,
            'payable' => $payable,
            'payments' => $payments,
            'paid_in' => $paidIn,
            'change' => $change,
            'balance' => $balance,
            'refund_due' => $refundDue,
            'cost_total' => $costTotal,
        ];
    }

    public function create(array $data, bool $canPrice, bool $canRate): JwInvoice
    {
        if (! empty($data['request_id']) && ($existing = JwInvoice::where('request_id', $data['request_id'])->first())) {
            return $existing; // double-click / retry protection
        }

        return DB::transaction(function () use ($data, $canPrice, $canRate) {
            $q = $this->quote($data, $canPrice, $canRate, true);
            $customer = ! empty($data['customer_id']) ? Customer::findOrFail($data['customer_id']) : null;
            $settle = $data['refund_settlement'] ?? 'cash';

            if (! $customer) {
                if ($q['balance']->isPositive()) {
                    throw ValidationException::withMessages(['customer_id' => 'Select a customer to leave a balance on account.']);
                }
                if ($q['refund_due']->isPositive() && $settle === 'credit') {
                    throw ValidationException::withMessages(['customer_id' => 'Select a customer to keep the old gold value as credit.']);
                }
            }

            $userId = $data['user_id'] ?? auth()->id();
            $at = $data['invoice_date'] ?? now();
            $paidAmount = BigDecimal::min($q['paid_in'], BigDecimal::max($q['payable'], BigDecimal::zero()));

            $invoice = JwInvoice::create([
                'branch_id' => $data['branch_id'],
                'customer_id' => $customer?->id,
                'user_id' => $userId,
                'metal_rate_id' => $q['sheet']['manual'] ?? false ? ($q['sheet']['based_on_rate_id'] ?? null) : $q['sheet']['id'],
                'invoice_no' => DocumentNumber::next(JwInvoice::class, 'invoice_no', $this->ctx->settings()['invoice_prefix'] ?? 'GJ'),
                'request_id' => $data['request_id'] ?? null,
                'invoice_date' => $at,
                'rate_snapshot' => $q['sheet'],
                'pricing_method' => $q['method'],
                'items_total' => (string) $q['items_total'],
                'discount' => (string) $q['discount'],
                'tax_total' => (string) collect($q['lines'])->reduce(fn ($c, $l) => $c->plus($l['price']['tax']), BigDecimal::zero()),
                'grand_total' => (string) $q['grand_total'],
                'old_gold_credit' => (string) $q['old_gold_total']->plus($q['credit_used']),
                'payable' => (string) $q['payable'],
                'paid_amount' => (string) $paidAmount,
                'change_amount' => (string) ($q['refund_due']->isPositive() && $settle === 'cash' ? $q['refund_due']->negated() : $q['change']),
                'balance' => (string) $q['balance'],
                'cost_total' => (string) $q['cost_total'],
                'payment_status' => $q['balance']->isPositive() ? ($paidAmount->isPositive() ? 'partial' : 'unpaid') : 'paid',
                'status' => 'completed',
                'notes' => $data['notes'] ?? null,
                'created_at' => $at,
                'updated_at' => $at,
            ]);

            foreach ($q['lines'] as $l) {
                /** @var JwItem $item */
                $item = $l['item'];
                $p = $l['price'];
                $invoice->items()->create([
                    'jw_item_id' => $item->id,
                    'item_code' => $item->item_code,
                    'name' => $item->name,
                    'karat' => $item->karat,
                    'purity' => $item->verified_purity ?? $item->gold_purity,
                    'gross_weight' => $item->gross_weight,
                    'net_metal_weight' => $item->net_metal_weight,
                    'gold_weight' => $p['gold_weight'],
                    'fine_gold_weight' => $p['fine_gold_weight'],
                    'rate_per_gram' => $p['rate_per_gram'],
                    'metal_value' => $p['metal_value'],
                    'making_charge' => $p['making_charge'],
                    'wastage_charge' => $p['wastage_charge'],
                    'stone_charges' => $p['stone_charges'],
                    'other_charges' => $p['other_charges'],
                    'discount' => $p['discount'],
                    'tax' => $p['tax'],
                    'line_total' => $p['line_total'],
                    'cost' => $item->purchase_cost,
                    'price_overridden' => $p['overridden'],
                    'override_reason' => $l['reason'],
                    'breakdown' => $p,
                ]);
                $item->update(['status' => 'sold', 'sold_invoice_id' => $invoice->id]);
                if ($p['overridden'] || (float) $p['discount'] > 0) {
                    AuditLog::record('price.override', $item, "Price changed on {$item->item_code} in {$invoice->invoice_no}", [
                        'computed' => $p['computed_total'], 'final' => $p['line_total'], 'discount' => $p['discount'], 'reason' => $l['reason'],
                    ]);
                }
            }

            foreach ($q['old_gold'] as $og) {
                OldGold::create($og + [
                    'branch_id' => $data['branch_id'],
                    'customer_id' => $customer?->id,
                    'user_id' => $userId,
                    'jw_invoice_id' => $invoice->id,
                    'reference' => DocumentNumber::next(OldGold::class, 'reference', 'OG'),
                    'received_at' => $at,
                    'type' => 'exchange',
                    'settlement' => 'exchange',
                    'rate_snapshot' => $q['sheet'],
                ]);
            }

            foreach ($q['payments'] as $p) {
                Payment::create([
                    'payable_type' => JwInvoice::class, 'payable_id' => $invoice->id, 'user_id' => $userId,
                    'amount' => (string) $p['amount'], 'method' => $p['method'], 'paid_on' => \Illuminate\Support\Carbon::parse($at)->toDateString(),
                ]);
            }
            if ($q['change']->isPositive()) {
                Payment::create([
                    'payable_type' => JwInvoice::class, 'payable_id' => $invoice->id, 'user_id' => $userId,
                    'amount' => (string) $q['change']->negated(), 'method' => 'cash', 'paid_on' => \Illuminate\Support\Carbon::parse($at)->toDateString(), 'note' => 'Change returned',
                ]);
            }
            if ($q['refund_due']->isPositive() && $settle === 'cash') {
                Payment::create([
                    'payable_type' => JwInvoice::class, 'payable_id' => $invoice->id, 'user_id' => $userId,
                    'amount' => (string) $q['refund_due']->negated(), 'method' => 'cash', 'paid_on' => \Illuminate\Support\Carbon::parse($at)->toDateString(), 'note' => 'Old gold balance paid to customer',
                ]);
            }

            if ($customer) {
                $entry = fn ($type, $debit, $credit, $note = null) => LedgerEntry::create([
                    'party_type' => 'customer', 'party_id' => $customer->id, 'entry_date' => $at, 'type' => $type,
                    'reference' => $invoice->invoice_no, 'source_type' => JwInvoice::class, 'source_id' => $invoice->id,
                    'debit' => (string) $debit, 'credit' => (string) $credit, 'note' => $note, 'user_id' => $userId,
                ]);
                $entry('invoice', $q['grand_total'], 0, 'Jewellery sale');
                if ($q['old_gold_total']->isPositive()) {
                    $entry('old_gold', 0, $q['old_gold_total'], 'Old gold taken in exchange');
                }
                $net = $q['paid_in']->minus($q['change']);
                if ($net->isPositive()) {
                    $entry('payment', 0, $net, 'Payment received');
                }
                if ($q['refund_due']->isPositive() && $settle === 'cash') {
                    $entry('cash_out', $q['refund_due'], 0, 'Old gold balance paid in cash');
                }
                // Store credit used needs no entry: the earlier credit simply offsets this invoice.
            }

            AuditLog::record('invoice.created', $invoice, "Invoice {$invoice->invoice_no} for ".($customer?->name ?? 'walk-in customer'), [
                'grand_total' => (string) $q['grand_total'], 'payable' => (string) $q['payable'], 'rate_id' => $q['sheet']['id'] ?? null, 'manual_rate' => $q['sheet']['manual'] ?? false,
            ]);

            return $invoice;
        });
    }
}

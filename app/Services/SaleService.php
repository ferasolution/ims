<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\Product;
use App\Models\Sale;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaleService
{
    public function __construct(protected StockService $stock, protected AccountService $accounts) {}

    /**
     * @param  array{branch_id:int, customer_id?:int|null, items:array<int, array{product_id:int, quantity:float, unit_price?:float}>,
     *               discount?:float, payment_method?:string, paid_amount?:float, channel?:string, notes?:string|null,
     *               due_date?:string|null, sale_date?:mixed, user_id?:int|null, prefix?:string}  $data
     */
    public function create(array $data): Sale
    {
        return DB::transaction(function () use ($data) {
            $items = collect($data['items'])->filter(fn ($i) => (float) ($i['quantity'] ?? 0) > 0)->values();
            if ($items->isEmpty()) {
                throw ValidationException::withMessages(['items' => 'Add at least one product.']);
            }

            $products = Product::whereIn('id', $items->pluck('product_id'))->get()->keyBy('id');

            $lines = [];
            $subtotal = $tax = $cost = 0;
            foreach ($items as $item) {
                $product = $products->get($item['product_id']);
                if (! $product) {
                    throw ValidationException::withMessages(['items' => 'A selected product no longer exists.']);
                }
                $loose = ($item['mode'] ?? 'pack') === 'loose';
                if ($loose) {
                    if (! $product->allow_loose || $product->pack_size <= 0) {
                        throw ValidationException::withMessages(['items' => "{$product->name} cannot be sold loose."]);
                    }
                    $looseQty = round((float) ($item['loose_qty'] ?? $item['quantity']), 3);
                    $qty = round($looseQty / $product->pack_size, 4);
                    $price = round((float) ($item['unit_price'] ?? $product->loose_price), 2);
                    $gross = round($looseQty * $price, 2);
                } else {
                    $qty = round((float) $item['quantity'], 4);
                    $price = round((float) ($item['unit_price'] ?? $product->price), 2);
                    $gross = round($qty * $price, 2);
                }
                if ((float) ($item['discount_amount'] ?? 0) > 0) {
                    // fixed rupee discount on this line; the % is worked out for the bill
                    $discAmt = min($gross, round((float) $item['discount_amount'], 2));
                    $discPct = $gross > 0 ? round($discAmt / $gross * 100, 2) : 0;
                } else {
                    $discPct = min(100, max(0, round((float) ($item['discount_percent'] ?? 0), 2)));
                    $discAmt = round($gross * $discPct / 100, 2);
                }
                $lineSub = round($gross - $discAmt, 2);
                $lineTax = round($lineSub * $product->tax_rate / 100, 2);
                $subtotal += $lineSub;
                $tax += $lineTax;
                $cost += round($qty * $product->cost_price, 2);
                $lines[] = [
                    'product_id' => $product->id, 'quantity' => $qty, 'unit_price' => $price,
                    'discount_percent' => $discPct, 'discount_amount' => $discAmt,
                    'cost_price' => $product->cost_price, 'tax_rate' => $product->tax_rate,
                    'tax_amount' => $lineTax, 'subtotal' => $lineSub,
                    'sale_mode' => $loose ? 'loose' : 'pack',
                    'loose_qty' => $loose ? $looseQty : null,
                    'loose_unit' => $loose ? $product->loose_unit : null,
                ];
            }

            $discount = min(round((float) ($data['discount'] ?? 0), 2), $subtotal + $tax);
            $grand = round($subtotal + $tax - $discount, 2);
            $tendered = round((float) ($data['paid_amount'] ?? $grand), 2);
            $paid = min($tendered, $grand);
            $change = max(0, round($tendered - $grand, 2));
            $status = $paid >= $grand ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid');

            $prefix = $data['prefix'] ?? (app(\App\Support\Tenancy::class)->tenant()?->setting('invoice_prefix') ?? 'INV');
            $sale = Sale::create([
                'tenant_id' => $data['tenant_id'] ?? null,
                'branch_id' => $data['branch_id'],
                'customer_id' => $data['customer_id'] ?? null,
                'doctor_id' => $data['doctor_id'] ?? null,
                'clinic_visit_id' => $data['clinic_visit_id'] ?? null,
                'user_id' => $data['user_id'] ?? auth()->id(),
                'invoice_no' => $data['invoice_no'] ?? DocumentNumber::next(Sale::class, 'invoice_no', $prefix),
                'sale_date' => $data['sale_date'] ?? now(),
                'channel' => $data['channel'] ?? 'pos',
                'subtotal' => $subtotal,
                'tax_total' => $tax,
                'discount' => $discount,
                'grand_total' => $grand,
                'cost_total' => $cost,
                'paid_amount' => $paid,
                'change_amount' => $change,
                'payment_method' => $data['payment_method'] ?? 'cash',
                'payment_status' => $status,
                'due_date' => $data['due_date'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            $realCost = 0.0;
            foreach ($lines as $line) {
                $movement = $this->stock->move(
                    $line['product_id'], $sale->branch_id, -$line['quantity'], 'sale', $sale->invoice_no, $sale,
                    userId: $sale->user_id, at: $data['sale_date'] ?? null,
                );
                // cost of what was actually sold: each batch's own purchase cost (e.g. a market purchase at a higher rate),
                // falling back to the item's cost price for batches without one (opening stock)
                $unitCost = $this->batchUnitCost($movement->batches ?: [], (float) $line['cost_price'], (float) $line['quantity']);
                $line['cost_price'] = $unitCost;
                $realCost += round($unitCost * $line['quantity'], 2);
                $sale->items()->create($line + ['batch_info' => $movement->batches ?: null]);
            }
            if (abs($realCost - $cost) > 0.001) {
                $sale->forceFill(['cost_total' => round($realCost, 2)])->saveQuietly();
            }

            if ($paid > 0) {
                Payment::create([
                    'tenant_id' => $sale->tenant_id,
                    'payable_type' => Sale::class,
                    'payable_id' => $sale->id,
                    'user_id' => $sale->user_id,
                    'amount' => $paid,
                    'method' => $sale->payment_method,
                    'paid_on' => $sale->sale_date->toDateString(),
                ]);
                if (empty($data['skip_accounts'])) {
                    $this->accounts->receive($sale->payment_method, $paid, 'sale', $sale->invoice_no, $sale, $sale->branch_id, 'Sale', $sale->sale_date, null, $sale->user_id);
                }
            }

            return $sale;
        });
    }

    /** Weighted cost per unit of the batches a sale line took from. */
    protected function batchUnitCost(array $taken, float $fallback, float $qty): float
    {
        if (! $taken || $qty <= 0) {
            return $fallback;
        }
        $ids = array_filter(array_column($taken, 'batch_id'));
        $costs = $ids ? \App\Models\ProductBatch::whereIn('id', $ids)->pluck('cost', 'id') : collect();
        $total = 0.0;
        $q = 0.0;
        foreach ($taken as $t) {
            $c = (float) ($costs[$t['batch_id'] ?? 0] ?? 0);
            $total += (float) $t['qty'] * ($c > 0 ? $c : $fallback);
            $q += (float) $t['qty'];
        }

        return $q > 0 ? round($total / $q, 4) : $fallback;
    }
}

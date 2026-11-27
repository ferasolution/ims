<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\Product;
use App\Models\Sale;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaleService
{
    public function __construct(protected StockService $stock) {}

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
                $qty = round((float) $item['quantity'], 2);
                $price = round((float) ($item['unit_price'] ?? $product->price), 2);
                $lineSub = round($qty * $price, 2);
                $lineTax = round($lineSub * $product->tax_rate / 100, 2);
                $subtotal += $lineSub;
                $tax += $lineTax;
                $cost += round($qty * $product->cost_price, 2);
                $lines[] = [
                    'product_id' => $product->id, 'quantity' => $qty, 'unit_price' => $price,
                    'cost_price' => $product->cost_price, 'tax_rate' => $product->tax_rate,
                    'tax_amount' => $lineTax, 'subtotal' => $lineSub,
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

            foreach ($lines as $line) {
                $sale->items()->create($line);
                $this->stock->move(
                    $line['product_id'], $sale->branch_id, -$line['quantity'], 'sale', $sale->invoice_no, $sale,
                    userId: $sale->user_id, at: $data['sale_date'] ?? null,
                );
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
            }

            return $sale;
        });
    }
}

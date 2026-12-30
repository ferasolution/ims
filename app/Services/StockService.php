<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

/**
 * Single entry point for every stock change. Keeps the stocks table and the movement ledger in sync.
 */
class StockService
{
    public function quantity(int $productId, int $branchId): float
    {
        return (float) (Stock::where('product_id', $productId)->where('branch_id', $branchId)->value('quantity') ?? 0);
    }

    /**
     * @param  float  $quantity  positive adds stock, negative removes it
     */
    public function move(
        int $productId,
        int $branchId,
        float $quantity,
        string $type,
        ?string $reference = null,
        ?Model $source = null,
        ?string $note = null,
        bool $allowNegative = false,
        ?int $userId = null,
        $at = null,
        array $batches = [],
        ?int $fromBatchId = null,
    ): StockMovement {
        $stock = Stock::where('product_id', $productId)->where('branch_id', $branchId)->lockForUpdate()->first();

        if (! $stock) {
            $stock = Stock::create(['product_id' => $productId, 'branch_id' => $branchId, 'quantity' => 0]);
        }

        $newQty = round($stock->quantity + $quantity, 4);

        if ($newQty < 0 && ! $allowNegative) {
            $name = $stock->product?->name ?? "#{$productId}";
            throw ValidationException::withMessages([
                'items' => "Not enough stock for {$name}. Available: ".rtrim(rtrim(number_format($stock->quantity, 4, '.', ''), '0'), '.'),
            ]);
        }

        $stock->quantity = $newQty;
        $stock->save();

        $movement = new StockMovement([
            'product_id' => $productId,
            'branch_id' => $branchId,
            'user_id' => $userId ?? auth()->id(),
            'type' => $type,
            'quantity' => $quantity,
            'balance_after' => $newQty,
            'reference' => $reference,
            'note' => $note,
        ]);
        if ($source) {
            $movement->source()->associate($source);
        }
        if ($this->tracksBatches()) {
            $movement->batches = $quantity >= 0
                ? $this->addBatches($productId, $branchId, $quantity, $batches)
                : $this->consumeBatches($productId, $branchId, -$quantity, $fromBatchId);
        }
        if ($at) {
            $movement->created_at = $at;
            $movement->updated_at = $at;
        }
        $movement->save();

        return $movement;
    }

    /** Batch / expiry tracking is used by pharmacy stores. */
    public function tracksBatches(): bool
    {
        return app(\App\Support\Tenancy::class)->tenant()?->business_type === 'pharmacy';
    }

    /**
     * @param  array<int, array{batch_no?:string, mfg_date?:string|null, exp_date?:string|null, qty?:float, cost?:float}>  $batches
     */
    protected function addBatches(int $productId, int $branchId, float $quantity, array $batches): array
    {
        if ($quantity == 0) {
            return [];
        }
        if (! $batches) {
            $batches = [['batch_no' => 'NO-BATCH', 'qty' => $quantity]];
        }
        $total = array_sum(array_map(fn ($b) => (float) ($b['qty'] ?? 0), $batches));
        if ($total <= 0) {
            $batches[0]['qty'] = $quantity;
        } elseif (abs($total - $quantity) > 0.0001) {
            $batches[] = ['batch_no' => 'NO-BATCH', 'qty' => round($quantity - $total, 4)];
        }

        $added = [];
        foreach ($batches as $b) {
            $qty = round((float) ($b['qty'] ?? 0), 4);
            if ($qty == 0) {
                continue;
            }
            $no = trim((string) ($b['batch_no'] ?? '')) ?: 'NO-BATCH';
            $exp = ! empty($b['exp_date']) ? \Illuminate\Support\Carbon::parse($b['exp_date'])->toDateString() : null;
            $mfg = ! empty($b['mfg_date']) ? \Illuminate\Support\Carbon::parse($b['mfg_date'])->toDateString() : null;
            $batch = \App\Models\ProductBatch::where('product_id', $productId)->where('branch_id', $branchId)
                ->where('batch_no', $no)->where('exp_date', $exp)->lockForUpdate()->first();
            if ($batch) {
                $batch->quantity = round($batch->quantity + $qty, 4);
                $batch->save();
            } else {
                $batch = \App\Models\ProductBatch::create([
                    'product_id' => $productId, 'branch_id' => $branchId, 'batch_no' => $no, 'mfg_date' => $mfg, 'exp_date' => $exp,
                    'quantity' => $qty, 'cost' => $b['cost'] ?? 0, 'purchase_id' => $b['purchase_id'] ?? null,
                ]);
            }
            $added[] = ['batch_id' => $batch->id, 'batch_no' => $no, 'mfg_date' => $mfg, 'exp_date' => $exp, 'qty' => $qty];
        }

        return $added;
    }

    /**
     * Oldest batch first: the batch that came in first is sold until it runs out, then the next one
     * (same expiry date order when batches arrived together). Returns the batches taken so transfers and returns can follow them.
     */
    protected function consumeBatches(int $productId, int $branchId, float $quantity, ?int $fromBatchId = null): array
    {
        $left = round($quantity, 4);
        $taken = [];
        $query = \App\Models\ProductBatch::where('product_id', $productId)->where('branch_id', $branchId)->where('quantity', '>', 0)->lockForUpdate();
        $batches = $query->get()->sortBy(fn ($b) => [$fromBatchId && $b->id === $fromBatchId ? 0 : 1, $b->created_at?->timestamp ?? 0, $b->exp_date ? $b->exp_date->timestamp : PHP_INT_MAX, $b->id])->values();

        foreach ($batches as $b) {
            if ($left <= 0) {
                break;
            }
            $use = min($left, (float) $b->quantity);
            $b->quantity = round($b->quantity - $use, 4);
            $b->save();
            $left = round($left - $use, 4);
            $taken[] = ['batch_id' => $b->id, 'batch_no' => $b->batch_no, 'mfg_date' => $b->mfg_date?->toDateString(), 'exp_date' => $b->exp_date?->toDateString(), 'qty' => round($use, 4)];
        }
        if ($left > 0) {
            $taken[] = ['batch_no' => 'NO-BATCH', 'mfg_date' => null, 'exp_date' => null, 'qty' => $left];
        }

        return $taken;
    }
}

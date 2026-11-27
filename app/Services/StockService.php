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
    ): StockMovement {
        $stock = Stock::where('product_id', $productId)->where('branch_id', $branchId)->lockForUpdate()->first();

        if (! $stock) {
            $stock = Stock::create(['product_id' => $productId, 'branch_id' => $branchId, 'quantity' => 0]);
        }

        $newQty = round($stock->quantity + $quantity, 2);

        if ($newQty < 0 && ! $allowNegative) {
            $name = $stock->product?->name ?? "#{$productId}";
            throw ValidationException::withMessages([
                'items' => "Not enough stock for {$name}. Available: ".rtrim(rtrim(number_format($stock->quantity, 2, '.', ''), '0'), '.'),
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
        if ($at) {
            $movement->created_at = $at;
            $movement->updated_at = $at;
        }
        $movement->save();

        return $movement;
    }
}

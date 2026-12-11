<?php

namespace App\Http\Controllers;

use App\Models\Adjustment;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class AdjustmentController extends Controller
{
    public const REASONS = [
        'damaged' => 'Damaged',
        'expired' => 'Expired',
        'lost' => 'Lost / Theft',
        'count_correction' => 'Stock count correction',
        'gift' => 'Free sample / Gift',
        'other' => 'Other',
    ];

    public function index()
    {
        $adjustments = Adjustment::with(['items.product:id,name,sku', 'user:id,name'])
            ->where('branch_id', $this->branchId())
            ->latest('id')->paginate(20);

        return Inertia::render('Adjustments/Index', ['adjustments' => $adjustments, 'reasons' => self::REASONS]);
    }

    public function create()
    {
        return Inertia::render('Adjustments/Form', ['reasons' => self::REASONS]);
    }

    public function store(Request $request, StockService $stock)
    {
        $tenantId = $this->tenant()->id;
        $data = $request->validate([
            'adjustment_date' => ['required', 'date'],
            'reason' => ['required', Rule::in(array_keys(self::REASONS))],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.type' => ['required', 'in:add,subtract'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.0001'],
            'items.*.batch_id' => ['nullable', 'integer'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $adjustment = DB::transaction(function () use ($data, $stock) {
            $adjustment = Adjustment::create([
                'branch_id' => $this->branchId(),
                'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(Adjustment::class, 'reference', 'ADJ'),
                'adjustment_date' => $data['adjustment_date'],
                'reason' => $data['reason'],
                'notes' => $data['notes'] ?? null,
            ]);
            foreach ($data['items'] as $item) {
                $adjustment->items()->create(collect($item)->only(['product_id', 'type', 'quantity'])->all());
                $qty = $item['type'] === 'add' ? $item['quantity'] : -$item['quantity'];
                $stock->move($item['product_id'], $adjustment->branch_id, $qty, 'adjustment', $adjustment->reference, $adjustment, self::REASONS[$data['reason']], fromBatchId: $item['batch_id'] ?? null);
            }
            \App\Models\AuditLog::record('stock.adjustment', $adjustment, "Adjustment {$adjustment->reference}: ".self::REASONS[$data['reason']], ['items' => $data['items']]);

            return $adjustment;
        });

        return redirect()->route('adjustments.index')->with('success', "Adjustment {$adjustment->reference} saved.");
    }
}

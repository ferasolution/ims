<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Transfer;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class TransferController extends Controller
{
    public function index()
    {
        $branchId = $this->branchId();
        $transfers = Transfer::with(['fromBranch:id,name', 'toBranch:id,name', 'user:id,name'])
            ->withCount('items')
            ->where(fn ($q) => $q->where('from_branch_id', $branchId)->orWhere('to_branch_id', $branchId))
            ->latest('id')->paginate(20);

        return Inertia::render('Transfers/Index', ['transfers' => $transfers]);
    }

    public function create()
    {
        return Inertia::render('Transfers/Form', [
            'branches' => Branch::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'canPickSource' => auth()->user()->canAccessAllBranches(),
        ]);
    }

    public function store(Request $request, StockService $stock)
    {
        $tenantId = $this->tenant()->id;
        $data = $request->validate([
            'from_branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'to_branch_id' => ['required', 'different:from_branch_id', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'transfer_date' => ['required', 'date'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ], [], ['to_branch_id' => 'destination branch']);

        if (! auth()->user()->canAccessAllBranches()) {
            abort_unless((int) $data['from_branch_id'] === $this->branchId(), 403);
        }

        $transfer = DB::transaction(function () use ($data, $stock) {
            $transfer = Transfer::create([
                'from_branch_id' => $data['from_branch_id'],
                'to_branch_id' => $data['to_branch_id'],
                'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(Transfer::class, 'reference', 'TRF'),
                'transfer_date' => $data['transfer_date'],
                'status' => 'completed',
                'notes' => $data['notes'] ?? null,
            ]);
            foreach ($data['items'] as $item) {
                $transfer->items()->create(['product_id' => $item['product_id'], 'quantity' => $item['quantity']]);
                $out = $stock->move($item['product_id'], $transfer->from_branch_id, -$item['quantity'], 'transfer_out', $transfer->reference, $transfer);
                $stock->move($item['product_id'], $transfer->to_branch_id, $item['quantity'], 'transfer_in', $transfer->reference, $transfer, batches: $out->batches ?? []);
            }

            \App\Models\AuditLog::record('transfer.created', $transfer, "Transfer {$transfer->reference}", ['items' => count($data['items'])]);

            return $transfer;
        });

        return redirect()->route('transfers.show', $transfer)->with('success', "Transfer {$transfer->reference} completed.");
    }

    public function show(Transfer $transfer)
    {
        $transfer->load(['items.product:id,name,sku', 'fromBranch', 'toBranch', 'user:id,name']);

        return Inertia::render('Transfers/Show', ['transfer' => $transfer]);
    }
}

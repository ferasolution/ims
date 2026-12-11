<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Adjustment;
use App\Models\ProductBatch;
use App\Services\DocumentNumber;
use App\Services\Pharmacy\PharmacyReports;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class BatchController extends Controller
{
    public function index(Request $request, PharmacyReports $reports)
    {
        $filters = $request->only(['search', 'view', 'branch']);
        $view = $filters['view'] ?? 'expiring';
        $days = (int) $this->setting('expiry_alert_days', 90);

        $rows = ProductBatch::with(['product:id,name,potency,sku,cost_price', 'branch:id,name'])
            ->where('quantity', '>', 0)
            ->when($filters['branch'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('batch_no', 'like', "%{$v}%")
                ->orWhereHas('product', fn ($p) => $p->where('name', 'like', "%{$v}%")->orWhere('sku', 'like', "%{$v}%"))))
            ->when($view === 'expiring', fn ($q) => $q->whereNotNull('exp_date')->where('exp_date', '>=', now()->toDateString())->where('exp_date', '<=', now()->addDays($days)->toDateString()))
            ->when($view === 'expired', fn ($q) => $q->whereNotNull('exp_date')->where('exp_date', '<', now()->toDateString()))
            ->orderByRaw('CASE WHEN exp_date IS NULL THEN 1 ELSE 0 END')->orderBy('exp_date')
            ->paginate(30)->withQueryString();

        $summary = $reports->expiry($days);

        return Inertia::render('Pharmacy/Batches', [
            'rows' => $rows, 'filters' => $filters + ['view' => $view], 'days' => $days,
            'summary' => ['expired' => $summary['expired'], 'soon' => $summary['soon'], 'value' => $summary['value']],
            'branches' => \App\Models\Branch::orderBy('id')->get(['id', 'name']),
        ]);
    }

    /** Remove an expired / damaged batch from stock through a recorded adjustment. */
    public function writeOff(Request $request, ProductBatch $batch, StockService $stock)
    {
        $data = $request->validate(['reason' => ['required', 'in:expired,damaged'], 'note' => ['nullable', 'string', 'max:191']]);
        abort_if($batch->quantity <= 0, 422, 'This batch is already empty.');

        DB::transaction(function () use ($batch, $data, $stock) {
            $adj = Adjustment::create([
                'branch_id' => $batch->branch_id, 'user_id' => auth()->id(), 'reference' => DocumentNumber::next(Adjustment::class, 'reference', 'ADJ'),
                'adjustment_date' => now()->toDateString(), 'reason' => $data['reason'],
                'notes' => trim("Batch {$batch->batch_no} written off. ".($data['note'] ?? '')),
            ]);
            $adj->items()->create(['product_id' => $batch->product_id, 'type' => 'subtract', 'quantity' => $batch->quantity]);
            $stock->move($batch->product_id, $batch->branch_id, -$batch->quantity, 'adjustment', $adj->reference, $adj, ucfirst($data['reason']).' batch '.$batch->batch_no, true, fromBatchId: $batch->id);
            \App\Models\AuditLog::record('batch.write_off', $batch, "Batch {$batch->batch_no} written off ({$data['reason']})", ['qty' => $batch->quantity]);
        });

        return back()->with('success', "Batch {$batch->batch_no} removed from stock.");
    }
}

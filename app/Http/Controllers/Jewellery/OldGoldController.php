<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\LedgerEntry;
use App\Models\OldGold;
use App\Models\Payment;
use App\Services\DocumentNumber;
use App\Services\Jewellery\OldGoldBuilder;
use App\Support\Jewellery\GoldCalc;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class OldGoldController extends JewelleryController
{
    public function index(Request $request)
    {
        $filters = $request->only(['search', 'type', 'from', 'to']);
        $base = OldGold::query()
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('reference', 'like', "%{$v}%")->orWhere('description', 'like', "%{$v}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$v}%"))))
            ->when($filters['type'] ?? null, fn ($q, $v) => $q->where('type', $v))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('received_at', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('received_at', '<=', $v));
        $totals = (clone $base)->selectRaw('COUNT(*) as count, COALESCE(SUM(gross_weight),0) as gross, COALESCE(SUM(fine_gold_weight),0) as fine, COALESCE(SUM(final_amount),0) as amount')->first();
        $rows = (clone $base)->with(['customer:id,name,phone', 'invoice:id,invoice_no', 'user:id,name'])->latest('received_at')->paginate(20)->withQueryString();

        return Inertia::render('Jewellery/OldGold/Index', ['rows' => $rows, 'totals' => $totals, 'filters' => $filters]);
    }

    public function create()
    {
        return Inertia::render('Jewellery/OldGold/Create', [
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone']),
            'karats' => array_keys(GoldCalc::KARATS),
            'units' => $this->ctx()->units()->factors(),
            'deduction' => $this->ctx()->settings()['old_gold_deduction_percent'] ?? 0,
            'canRate' => $this->can('rates.edit'),
        ]);
    }

    public function quote(Request $request, OldGoldBuilder $builder)
    {
        return response()->json($builder->build($request->all(), $this->ctx()->sheet(), $this->can('rates.edit')));
    }

    public function store(Request $request, OldGoldBuilder $builder)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tid)],
            'new_customer.name' => ['nullable', 'string', 'max:191'],
            'new_customer.phone' => ['nullable', 'string', 'max:40'],
            'description' => ['required', 'string', 'max:191'],
            'gross_weight' => ['required', 'array'],
            'stone_deduction' => ['nullable', 'array'],
            'karat' => ['nullable', 'string', 'max:10'],
            'tested_purity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'deduction_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'buy_rate_per_gram' => ['nullable', 'numeric', 'min:0'],
            'settlement' => ['required', 'in:cash,credit'],
            'photo' => ['nullable', 'image', 'max:4096'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
        if (empty($data['tested_purity']) && empty($data['karat'])) {
            throw ValidationException::withMessages(['tested_purity' => 'Enter the tested purity or select a karat.']);
        }

        $og = DB::transaction(function () use ($data, $request, $builder) {
            $customer = ! empty($data['customer_id']) ? Customer::find($data['customer_id']) : null;
            if (! $customer && ! empty($data['new_customer']['name'])) {
                $customer = Customer::create(['name' => $data['new_customer']['name'], 'phone' => $data['new_customer']['phone'] ?? null]);
            }
            if ($data['settlement'] === 'credit' && ! $customer) {
                throw ValidationException::withMessages(['customer_id' => 'Select a customer to keep the amount as credit.']);
            }

            $sheet = $this->ctx()->sheet();
            $built = $builder->build($data, $sheet, $this->can('rates.edit'));
            $og = OldGold::create($built + [
                'branch_id' => $this->branchId(),
                'customer_id' => $customer?->id,
                'user_id' => auth()->id(),
                'reference' => DocumentNumber::next(OldGold::class, 'reference', 'OG'),
                'received_at' => now(),
                'type' => 'purchase',
                'settlement' => $data['settlement'],
                'cash_paid' => $data['settlement'] === 'cash' ? $built['final_amount'] : 0,
                'photo' => $request->hasFile('photo') ? $request->file('photo')->store('old-gold/'.$this->tenant()->id, 'public') : null,
                'rate_snapshot' => $sheet,
                'notes' => $data['notes'] ?? null,
            ]);

            if ($data['settlement'] === 'cash') {
                Payment::create(['payable_type' => OldGold::class, 'payable_id' => $og->id, 'user_id' => auth()->id(), 'amount' => '-'.$built['final_amount'], 'method' => 'cash', 'paid_on' => now()->toDateString(), 'note' => 'Old gold purchased']);
            }
            if ($customer) {
                $e = fn ($type, $d, $c, $n) => LedgerEntry::create(['party_type' => 'customer', 'party_id' => $customer->id, 'entry_date' => now(), 'type' => $type, 'reference' => $og->reference, 'source_type' => OldGold::class, 'source_id' => $og->id, 'debit' => $d, 'credit' => $c, 'note' => $n, 'user_id' => auth()->id()]);
                $e('old_gold', 0, $built['final_amount'], 'Old gold purchased from customer');
                if ($data['settlement'] === 'cash') {
                    $e('cash_out', $built['final_amount'], 0, 'Paid in cash');
                }
            }
            AuditLog::record('oldgold.purchase', $og, "Old gold {$og->reference}: {$og->fine_gold_weight} g fine for {$og->final_amount}", ['settlement' => $data['settlement']]);

            return $og;
        });

        return redirect()->route('jw.oldgold.show', $og)->with('success', "Old gold {$og->reference} recorded.");
    }

    public function show(OldGold $oldGold)
    {
        $oldGold->load(['customer', 'user:id,name', 'invoice:id,invoice_no', 'branch']);

        return Inertia::render('Jewellery/OldGold/Show', ['og' => $oldGold]);
    }
}

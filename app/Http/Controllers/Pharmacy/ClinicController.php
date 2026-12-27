<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ClinicVisit;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\Product;
use App\Services\Pharmacy\ClinicService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ClinicController extends Controller
{
    protected function clinicBranch(): Branch
    {
        $current = $this->branch();
        if ($current?->kind === 'clinic') {
            return $current;
        }

        return Branch::where('kind', 'clinic')->where('is_locked', false)->orderBy('id')->firstOrFail();
    }

    public function index(Request $request)
    {
        $filters = $request->only(['search', 'doctor', 'type', 'status', 'from', 'to']);
        $base = ClinicVisit::query()
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('patient_name', 'like', "%{$v}%")->orWhere('patient_phone', 'like', "%{$v}%")->orWhere('visit_no', 'like', "%{$v}%")))
            ->when($filters['doctor'] ?? null, fn ($q, $v) => $q->where('doctor_id', $v))
            ->when($filters['type'] ?? null, fn ($q, $v) => $q->where('type', $v))
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('visit_date', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('visit_date', '<=', $v));
        $totals = (clone $base)->completed()->selectRaw('COUNT(*) as n, COALESCE(SUM(fee),0) as fees, COALESCE(SUM(medicine_total),0) as meds, COALESCE(SUM(total),0) as total,
            COALESCE(SUM(doctor_share),0) as doctor, COALESCE(SUM(shop_share),0) as shop, COALESCE(SUM(clinic_share),0) as clinic')->first();
        $today = ClinicVisit::completed()->whereDate('visit_date', now()->toDateString())->selectRaw('COUNT(*) as n, COALESCE(SUM(total),0) as total')->first();

        return Inertia::render('Pharmacy/Clinic/Index', [
            'visits' => (clone $base)->with(['doctor:id,name', 'user:id,name'])->latest('visit_date')->paginate(20)->withQueryString(),
            'totals' => $totals, 'today' => $today, 'filters' => $filters,
            'waiting' => $this->waiting(),
            'followUps' => ClinicVisit::completed()->with('doctor:id,name')->whereNotNull('follow_up_date')
                ->whereBetween('follow_up_date', [now()->subDays(7)->toDateString(), now()->addDays(3)->toDateString()])
                ->orderBy('follow_up_date')->limit(100)
                ->get(['id', 'visit_no', 'patient_name', 'patient_phone', 'doctor_id', 'follow_up_date', 'reminder_sent_at', 'visit_date']),
            'doctors' => Doctor::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function create()
    {
        $branch = $this->clinicBranch();
        $user = auth()->user();

        return Inertia::render('Pharmacy/Clinic/Desk', [
            'branch' => $branch->only(['id', 'name']),
            'doctors' => Doctor::where('is_active', true)->orderBy('name')->get(['id', 'name', 'qualification', 'fee', 'share_percent', 'user_id']),
            'myDoctorId' => Doctor::where('user_id', $user->id)->value('id'),
            'customers' => Customer::orderBy('name')->limit(2000)->get(['id', 'name', 'phone', 'code', 'age', 'gender', 'discount_percent']),
            'products' => $this->products($branch->id),
            'waiting' => $this->waiting(),
            'settings' => array_intersect_key($this->tenant()->allSettings(), array_flip(['loose_sizes', 'doctor_share_percent', 'counter_shop_percent'])),
        ]);
    }

    protected function waiting()
    {
        return ClinicVisit::with('doctor:id,name')->where('status', 'waiting')->orderBy('visit_date')
            ->get(['id', 'visit_no', 'token_no', 'patient_name', 'patient_phone', 'patient_age', 'patient_gender', 'doctor_id', 'visit_date']);
    }

    /** Step 1: reception issues a token. */
    public function token(Request $request, ClinicService $clinic)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tid)],
            'patient_name' => ['required_without:customer_id', 'nullable', 'string', 'max:191'],
            'patient_phone' => ['nullable', 'string', 'max:40'],
            'patient_age' => ['nullable', 'integer', 'min:0', 'max:130'],
            'patient_gender' => ['nullable', 'in:male,female,other'],
            'doctor_id' => ['required', Rule::exists('doctors', 'id')->where('tenant_id', $tid)],
            'fee' => ['nullable', 'numeric', 'min:0'],
        ], ['patient_name.required_without' => 'Enter the patient name or pick a returning patient.']);
        $visit = $clinic->register($data + ['branch_id' => $this->clinicBranch()->id]);

        return redirect()->route('ph.clinic.show', $visit)->with('success', "Token #{$visit->token_no} issued to {$visit->patient_name}.");
    }

    /** Step 2: checkout screen when the patient leaves. */
    public function checkout(ClinicVisit $visit)
    {
        if ($visit->status !== 'waiting') {
            return redirect()->route('ph.clinic.show', $visit);
        }
        $visit->load(['doctor:id,name,qualification,fee,share_percent', 'customer:id,name,phone,code,age,gender,discount_percent']);
        $branch = Branch::findOrFail($visit->branch_id);

        return Inertia::render('Pharmacy/Clinic/Desk', [
            'visit' => $visit,
            'branch' => $branch->only(['id', 'name']),
            'doctors' => Doctor::whereKey($visit->doctor_id)->get(['id', 'name', 'qualification', 'fee', 'share_percent', 'user_id']),
            'myDoctorId' => null,
            'customers' => [],
            'products' => $this->products($branch->id),
            'waiting' => $this->waiting(),
            'settings' => array_intersect_key($this->tenant()->allSettings(), array_flip(['loose_sizes', 'doctor_share_percent', 'counter_shop_percent'])),
        ]);
    }

    public function complete(Request $request, ClinicVisit $visit, ClinicService $clinic)
    {
        $data = $request->validate($this->billRules() + [
            'doctor_notes' => ['nullable', 'string', 'max:4000'],
            'advice' => ['nullable', 'string', 'max:4000'],
            'follow_up_date' => ['nullable', 'date', 'after_or_equal:today'],
            'med_tablets' => ['nullable', 'integer', 'min:1', 'max:5000'],
            'med_syrup_ml' => ['nullable', 'integer', 'min:1', 'max:5000'],
            'med_tablets_qty' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'med_tablets_rate' => ['nullable', 'numeric', 'min:0'],
            'med_syrup_qty' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'med_syrup_rate' => ['nullable', 'numeric', 'min:0'],
        ]);
        $data['items'] = $this->normaliseItems($data['items'] ?? []);
        $visit = $clinic->complete($visit, $data);
        \App\Services\WhatsApp\AutoSender::visit($visit);

        return redirect()->route('ph.clinic.show', $visit)->with('success', "Bill {$visit->visit_no} saved for {$visit->patient_name}.");
    }

    public function cancel(ClinicVisit $visit, ClinicService $clinic)
    {
        $clinic->cancel($visit);

        return back()->with('success', "Token #{$visit->token_no} cancelled.");
    }

    /** Marks a WhatsApp message (prescription or follow-up reminder) as sent. */
    public function sent(Request $request, ClinicVisit $visit)
    {
        $kind = $request->validate(['kind' => ['required', 'in:rx,reminder']])['kind'];
        $visit->forceFill([$kind === 'rx' ? 'rx_sent_at' : 'reminder_sent_at' => now()])->save();
        \App\Models\AuditLog::record('clinic.whatsapp', $visit, ($kind === 'rx' ? 'Prescription' : 'Follow-up reminder')." sent on WhatsApp to {$visit->patient_name}");

        return back();
    }

    protected function billRules(): array
    {
        $tid = $this->tenant()->id;

        return [
            'fee' => ['nullable', 'numeric', 'min:0'],
            'complaint' => ['nullable', 'string', 'max:2000'],
            'prescription' => ['nullable', 'string', 'max:4000'],
            'items' => ['nullable', 'array'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tid)],
            'items.*.mode' => ['required', 'in:pack,loose'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.loose_qty' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['required', 'in:cash,card,bank,mobile'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
        ];
    }

    protected function normaliseItems(array $items): array
    {
        return collect($items)->map(fn ($i) => $i + ['quantity' => $i['mode'] === 'loose' ? ($i['loose_qty'] ?? 0) : ($i['quantity'] ?? 0)])->all();
    }

    /** One step bill: counter / loose sale (or a doctor visit billed immediately). */
    public function store(Request $request, ClinicService $clinic)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tid)],
            'patient_name' => ['nullable', 'string', 'max:191'],
            'patient_phone' => ['nullable', 'string', 'max:40'],
            'patient_age' => ['nullable', 'integer', 'min:0', 'max:130'],
            'patient_gender' => ['nullable', 'in:male,female,other'],
            'doctor_id' => ['nullable', Rule::exists('doctors', 'id')->where('tenant_id', $tid)],
            'fee' => ['nullable', 'numeric', 'min:0'],
            'complaint' => ['nullable', 'string', 'max:2000'],
            'prescription' => ['nullable', 'string', 'max:4000'],
            'items' => ['nullable', 'array'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tid)],
            'items.*.mode' => ['required', 'in:pack,loose'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.loose_qty' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['required', 'in:cash,card,bank,mobile'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
            'med_tablets' => ['nullable', 'integer', 'min:1', 'max:5000'],
            'med_syrup_ml' => ['nullable', 'integer', 'min:1', 'max:5000'],
            'med_tablets_qty' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'med_tablets_rate' => ['nullable', 'numeric', 'min:0'],
            'med_syrup_qty' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'med_syrup_rate' => ['nullable', 'numeric', 'min:0'],
        ]);
        if (empty($data['customer_id']) && empty($data['patient_name'])) {
            $data['patient_name'] = 'Walk-in patient';
        }
        $data['items'] = collect($data['items'] ?? [])->map(fn ($i) => $i + ['quantity' => $i['mode'] === 'loose' ? ($i['loose_qty'] ?? 0) : ($i['quantity'] ?? 0)])->all();

        $visit = $clinic->create($data + ['branch_id' => $this->clinicBranch()->id]);
        \App\Services\WhatsApp\AutoSender::visit($visit);

        return redirect()->route('ph.clinic.show', $visit)->with('success', "Bill {$visit->visit_no} saved.");
    }

    public function show(ClinicVisit $visit)
    {
        $visit->load(['doctor', 'customer', 'branch', 'user:id,name', 'sale.items.product:id,name,potency']);

        return Inertia::render('Pharmacy/Clinic/Show', ['visit' => $visit]);
    }

    protected function products(int $branchId): array
    {
        return Product::query()->where('products.is_active', true)
            ->leftJoin('stocks', fn ($j) => $j->on('stocks.product_id', '=', 'products.id')->where('stocks.branch_id', '=', $branchId))
            ->select('products.id', 'products.name', 'products.potency', 'products.form', 'products.sku', 'products.barcode', 'products.price',
                'products.pack_size', 'products.loose_unit', 'products.loose_price', 'products.allow_loose')
            ->selectRaw('COALESCE(stocks.quantity, 0) as stock')
            ->where('stocks.quantity', '>', 0) // the clinic dispenses only what is in its own stock
            ->orderBy('products.name')->limit(3000)->get()->all();
    }
}

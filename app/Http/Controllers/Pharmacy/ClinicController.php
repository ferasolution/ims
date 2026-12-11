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
        $filters = $request->only(['search', 'doctor', 'type', 'from', 'to']);
        $base = ClinicVisit::query()
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('patient_name', 'like', "%{$v}%")->orWhere('patient_phone', 'like', "%{$v}%")->orWhere('visit_no', 'like', "%{$v}%")))
            ->when($filters['doctor'] ?? null, fn ($q, $v) => $q->where('doctor_id', $v))
            ->when($filters['type'] ?? null, fn ($q, $v) => $q->where('type', $v))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('visit_date', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('visit_date', '<=', $v));
        $totals = (clone $base)->selectRaw('COUNT(*) as n, COALESCE(SUM(fee),0) as fees, COALESCE(SUM(medicine_total),0) as meds, COALESCE(SUM(total),0) as total,
            COALESCE(SUM(doctor_share),0) as doctor, COALESCE(SUM(shop_share),0) as shop, COALESCE(SUM(clinic_share),0) as clinic')->first();
        $today = ClinicVisit::whereDate('visit_date', now()->toDateString())->selectRaw('COUNT(*) as n, COALESCE(SUM(total),0) as total')->first();

        return Inertia::render('Pharmacy/Clinic/Index', [
            'visits' => (clone $base)->with(['doctor:id,name', 'user:id,name'])->latest('visit_date')->paginate(20)->withQueryString(),
            'totals' => $totals, 'today' => $today, 'filters' => $filters,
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
            'settings' => array_intersect_key($this->tenant()->allSettings(), array_flip(['loose_sizes', 'doctor_share_percent', 'counter_shop_percent'])),
        ]);
    }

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
        ]);
        if (empty($data['customer_id']) && empty($data['patient_name'])) {
            $data['patient_name'] = 'Walk-in patient';
        }
        $data['items'] = collect($data['items'] ?? [])->map(fn ($i) => $i + ['quantity' => $i['mode'] === 'loose' ? ($i['loose_qty'] ?? 0) : ($i['quantity'] ?? 0)])->all();

        $visit = $clinic->create($data + ['branch_id' => $this->clinicBranch()->id]);

        return redirect()->route('ph.clinic.show', $visit)->with('success', "Fee slip {$visit->visit_no} saved. Token #{$visit->token_no}.");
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
            ->orderBy('products.name')->limit(1500)->get()->all();
    }
}

<?php

namespace App\Services\Pharmacy;

use App\Models\AuditLog;
use App\Models\ClinicVisit;
use App\Models\Customer;
use App\Models\Doctor;
use App\Services\AccountService;
use App\Services\DocumentNumber;
use App\Services\SaleService;
use App\Support\Tenancy;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Clinic bill = doctor fee (if a doctor saw the patient) + loose / packed medicine from the dispensary stock.
 * Split rules (store settings, editable):
 *   consultation : doctor gets doctor_share_percent (default 60%) of the total, shop gets the rest (40%)
 *   counter/loose: shop gets counter_shop_percent (default 40%) of the total, clinic keeps the rest (60%)
 */
class ClinicService
{
    public function __construct(protected SaleService $sales, protected AccountService $accounts) {}

    public static function split(float $total, ?Doctor $doctor, array $settings): array
    {
        if ($doctor) {
            $pct = $doctor->share_percent ?? (float) ($settings['doctor_share_percent'] ?? 60);
            $doc = round($total * $pct / 100, 2);

            return ['type' => 'consultation', 'doctor_percent' => $pct, 'doctor_share' => $doc, 'shop_share' => round($total - $doc, 2), 'clinic_share' => 0.0];
        }
        $shopPct = (float) ($settings['counter_shop_percent'] ?? 40);
        $shop = round($total * $shopPct / 100, 2);

        return ['type' => 'counter', 'doctor_percent' => 0.0, 'doctor_share' => 0.0, 'shop_share' => $shop, 'clinic_share' => round($total - $shop, 2)];
    }

    protected static ?bool $workflow = null;

    /** True once the token/checkout columns exist (guards early migrations that seed demo data). */
    public static function hasWorkflow(): bool
    {
        return self::$workflow ??= \Illuminate\Support\Facades\Schema::hasColumn('clinic_visits', 'status');
    }

    protected function patient(array $data): array
    {
        $customer = ! empty($data['customer_id']) ? Customer::findOrFail($data['customer_id']) : null;
        if (! $customer && ! empty($data['patient_name']) && ! empty($data['patient_phone'])) {
            $customer = Customer::where('phone', $data['patient_phone'])->first() ?? Customer::create([
                'name' => $data['patient_name'], 'phone' => $data['patient_phone'], 'age' => $data['patient_age'] ?? null,
                'gender' => $data['patient_gender'] ?? null, 'code' => DocumentNumber::next(Customer::class, 'code', 'C'),
            ]);
        }
        if ($customer && (! empty($data['patient_age']) || ! empty($data['patient_gender']))) {
            $customer->fill(array_filter(['age' => $data['patient_age'] ?? null, 'gender' => $data['patient_gender'] ?? null]))->save();
        }

        return [$customer, [
            'customer_id' => $customer?->id,
            'patient_name' => $customer?->name ?? (trim((string) ($data['patient_name'] ?? '')) ?: 'Walk-in patient'),
            'patient_phone' => $customer?->phone ?? ($data['patient_phone'] ?? null),
            'patient_age' => ($data['patient_age'] ?? null) ?: $customer?->age,
            'patient_gender' => ($data['patient_gender'] ?? null) ?: $customer?->gender,
        ]];
    }

    protected function token($at): int
    {
        return ClinicVisit::whereDate('visit_date', \Illuminate\Support\Carbon::parse($at)->toDateString())->count() + 1;
    }

    /**
     * Step 1 (reception): patient arrives, gets a token for the doctor. Nothing is billed yet.
     */
    public function register(array $data): ClinicVisit
    {
        return DB::transaction(function () use ($data) {
            $settings = app(Tenancy::class)->tenant()->allSettings();
            $doctor = Doctor::findOrFail($data['doctor_id']);
            $at = $data['visit_date'] ?? now();
            [, $patient] = $this->patient($data);

            $visit = ClinicVisit::create($patient + [
                'branch_id' => $data['branch_id'],
                'doctor_id' => $doctor->id,
                'user_id' => $data['user_id'] ?? auth()->id(),
                'visit_no' => DocumentNumber::next(ClinicVisit::class, 'visit_no', $settings['visit_prefix'] ?? 'CL'),
                'token_no' => $this->token($at),
                'type' => 'consultation',
                'status' => 'waiting',
                'visit_date' => $at,
                'fee' => round((float) ($data['fee'] ?? $doctor->fee), 2),
                'payment_method' => 'cash',
            ]);
            AuditLog::record('clinic.token', $visit, "Token #{$visit->token_no} for {$visit->patient_name} with {$doctor->name}");

            return $visit;
        });
    }

    /**
     * Step 2 (checkout): doctor's notes, prescription, medicines and full bill when the patient leaves.
     */
    public function complete(ClinicVisit $visit, array $data): ClinicVisit
    {
        if ($visit->status !== 'waiting') {
            throw ValidationException::withMessages(['visit' => 'This visit is already '.$visit->status.'.']);
        }

        return DB::transaction(function () use ($visit, $data) {
            $doctor = $visit->doctor_id ? Doctor::find($visit->doctor_id) : null;
            $fields = $this->bill($data + ['branch_id' => $visit->branch_id, 'customer_id' => $visit->customer_id], $doctor, $data['completed_at'] ?? now(), $visit->visit_no);
            $visit->update($fields + [
                'complaint' => $data['complaint'] ?? null,
                'doctor_notes' => $data['doctor_notes'] ?? null,
                'prescription' => $data['prescription'] ?? null,
                'advice' => $data['advice'] ?? null,
                'follow_up_date' => $data['follow_up_date'] ?? null,
                'med_tablets' => $data['med_tablets'] ?? null,
                'med_syrup_ml' => $data['med_syrup_ml'] ?? null,
                'med_tablets_qty' => ! empty($data['med_tablets']) ? ($data['med_tablets_qty'] ?? null) : null,
                'med_tablets_rate' => ! empty($data['med_tablets']) ? ($data['med_tablets_rate'] ?? null) : null,
                'med_syrup_qty' => ! empty($data['med_syrup_ml']) ? ($data['med_syrup_qty'] ?? null) : null,
                'med_syrup_rate' => ! empty($data['med_syrup_ml']) ? ($data['med_syrup_rate'] ?? null) : null,
            ]);
            if ($visit->sale_id) {
                \App\Models\Sale::whereKey($visit->sale_id)->update(['clinic_visit_id' => $visit->id]);
            }
            $this->afterBill($visit, $doctor);

            return $visit->fresh();
        });
    }

    public function cancel(ClinicVisit $visit): void
    {
        if ($visit->status !== 'waiting') {
            throw ValidationException::withMessages(['visit' => 'Only waiting visits can be cancelled.']);
        }
        $visit->update(['status' => 'cancelled', 'fee' => 0]);
        AuditLog::record('clinic.cancel', $visit, "Token #{$visit->token_no} {$visit->patient_name} cancelled (left without billing)");
    }

    /** One step visit: counter / loose sale, or a full doctor visit billed straight away. */
    public function create(array $data): ClinicVisit
    {
        return DB::transaction(function () use ($data) {
            $settings = app(Tenancy::class)->tenant()->allSettings();
            $doctor = ! empty($data['doctor_id']) ? Doctor::findOrFail($data['doctor_id']) : null;
            $at = $data['visit_date'] ?? now();
            [$customer, $patient] = $this->patient($data);
            $visitNo = DocumentNumber::next(ClinicVisit::class, 'visit_no', $settings['visit_prefix'] ?? 'CL');
            $fields = $this->bill($data + ['customer_id' => $customer?->id], $doctor, $at, $visitNo);

            $visit = ClinicVisit::create($patient + $fields + array_filter([
                'branch_id' => $data['branch_id'],
                'doctor_id' => $doctor?->id,
                'user_id' => $data['user_id'] ?? auth()->id(),
                'visit_no' => $visitNo,
                'token_no' => $this->token($at),
                'visit_date' => $at,
                'complaint' => $data['complaint'] ?? null,
                'prescription' => $data['prescription'] ?? null,
                'med_tablets' => $data['med_tablets'] ?? null,
                'med_syrup_ml' => $data['med_syrup_ml'] ?? null,
                'med_tablets_qty' => ! empty($data['med_tablets']) ? ($data['med_tablets_qty'] ?? null) : null,
                'med_tablets_rate' => ! empty($data['med_tablets']) ? ($data['med_tablets_rate'] ?? null) : null,
                'med_syrup_qty' => ! empty($data['med_syrup_ml']) ? ($data['med_syrup_qty'] ?? null) : null,
                'med_syrup_rate' => ! empty($data['med_syrup_ml']) ? ($data['med_syrup_rate'] ?? null) : null,
                'created_at' => $at,
                'updated_at' => $at,
            ], fn ($v) => $v !== null));
            if ($visit->sale_id) {
                \App\Models\Sale::whereKey($visit->sale_id)->update(['clinic_visit_id' => $visit->id]);
            }
            $this->afterBill($visit, $doctor);

            return $visit;
        });
    }

    /** Builds the medicine sale, totals and split. Returns visit columns. */
    public static function looseCharge(array $d): float
    {
        $t = ! empty($d['med_tablets']) ? (float) ($d['med_tablets_qty'] ?? 0) * (float) ($d['med_tablets_rate'] ?? 0) : 0;
        $s = ! empty($d['med_syrup_ml']) ? (float) ($d['med_syrup_qty'] ?? 0) * (float) ($d['med_syrup_rate'] ?? 0) : 0;

        return round($t + $s, 2);
    }

    protected function bill(array $data, ?Doctor $doctor, $at, string $visitNo): array
    {
        $settings = app(Tenancy::class)->tenant()->allSettings();
        $userId = $data['user_id'] ?? auth()->id();
        $fee = $doctor ? round((float) ($data['fee'] ?? $doctor->fee), 2) : 0.0;
        $items = array_values(array_filter($data['items'] ?? [], fn ($i) => (float) ($i['quantity'] ?? $i['loose_qty'] ?? 0) > 0));
        $loose = ! empty($data['med_tablets']) || ! empty($data['med_syrup_ml']);
        if (! $doctor && ! $items && ! $loose) {
            throw ValidationException::withMessages(['items' => 'Choose the loose medicine given (tablets or drops), or select the doctor who saw the patient.']);
        }

        $sale = null;
        $medicineTotal = 0.0;
        $medicineCost = 0.0;
        if ($items) {
            $sale = $this->sales->create([
                'branch_id' => $data['branch_id'], 'customer_id' => $data['customer_id'] ?? null, 'doctor_id' => $doctor?->id, 'user_id' => $userId,
                'items' => $items, 'discount' => 0, 'payment_method' => $data['payment_method'] ?? 'cash', 'channel' => 'clinic',
                'sale_date' => $at, 'prefix' => $settings['visit_prefix'] ?? 'CL', 'skip_accounts' => true,
                'invoice_no' => DocumentNumber::next(\App\Models\Sale::class, 'invoice_no', ($settings['visit_prefix'] ?? 'CL').'M'),
            ]);
            $medicineTotal = (float) $sale->grand_total;
            $medicineCost = (float) $sale->cost_total;
        }

        // loose clinic medicine (tablets / syrup) charged by quantity x rate
        $medicineTotal = round($medicineTotal + self::looseCharge($data), 2);
        $discount = min(round((float) ($data['discount'] ?? 0), 2), $fee + $medicineTotal);
        $total = round($fee + $medicineTotal - $discount, 2);
        $paid = round((float) ($data['paid_amount'] ?? $total), 2);
        if ($paid + 0.001 < $total) {
            throw ValidationException::withMessages(['paid_amount' => 'Clinic bills are collected in full. Amount due: '.$total]);
        }
        $split = self::split($total, $doctor, $settings);

        return [
            'sale_id' => $sale?->id,
            'type' => $split['type'],
            'fee' => $fee,
            'medicine_total' => $medicineTotal,
            'discount' => $discount,
            'total' => $total,
            'paid_amount' => $total,
            'payment_method' => $data['payment_method'] ?? 'cash',
            'doctor_percent' => $split['doctor_percent'],
            'doctor_share' => $split['doctor_share'],
            'shop_share' => $split['shop_share'],
            'clinic_share' => $split['clinic_share'],
            'medicine_cost' => $medicineCost,
        ] + (self::hasWorkflow() ? ['status' => 'completed', 'completed_at' => $at] : []);
    }

    protected function afterBill(ClinicVisit $visit, ?Doctor $doctor): void
    {
        $at = $visit->completed_at ?? $visit->visit_date;
        $this->accounts->receive($visit->payment_method, (float) $visit->total, 'clinic', $visit->visit_no, $visit, $visit->branch_id,
            $doctor ? "Clinic: {$doctor->name}" : 'Clinic counter', $at, null, $visit->user_id);
        AuditLog::record('clinic.visit', $visit, "Clinic {$visit->visit_no} {$visit->patient_name}: total {$visit->total}".($doctor ? ", doctor {$doctor->name} {$visit->doctor_share}" : ''),
            ['doctor_share' => $visit->doctor_share, 'shop_share' => $visit->shop_share, 'clinic_share' => $visit->clinic_share]);
    }
}

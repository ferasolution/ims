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

    public function create(array $data): ClinicVisit
    {
        return DB::transaction(function () use ($data) {
            $tenant = app(Tenancy::class)->tenant();
            $settings = $tenant->allSettings();
            $doctor = ! empty($data['doctor_id']) ? Doctor::findOrFail($data['doctor_id']) : null;
            $at = $data['visit_date'] ?? now();
            $userId = $data['user_id'] ?? auth()->id();

            $customer = ! empty($data['customer_id']) ? Customer::findOrFail($data['customer_id']) : null;
            if (! $customer && ! empty($data['patient_name']) && ! empty($data['patient_phone'])) {
                $customer = Customer::where('phone', $data['patient_phone'])->first() ?? Customer::create([
                    'name' => $data['patient_name'], 'phone' => $data['patient_phone'], 'age' => $data['patient_age'] ?? null,
                    'gender' => $data['patient_gender'] ?? null, 'code' => DocumentNumber::next(Customer::class, 'code', 'C'),
                ]);
            }
            $patientName = $customer?->name ?? trim((string) ($data['patient_name'] ?? '')) ?: 'Walk-in patient';

            $fee = $doctor ? round((float) ($data['fee'] ?? $doctor->fee), 2) : 0.0;
            $items = array_values(array_filter($data['items'] ?? [], fn ($i) => (float) ($i['quantity'] ?? $i['loose_qty'] ?? 0) > 0));
            if (! $doctor && ! $items) {
                throw ValidationException::withMessages(['items' => 'Add medicine, or select the doctor who saw the patient.']);
            }

            $sale = null;
            $medicineTotal = 0.0;
            $medicineCost = 0.0;
            if ($items) {
                $sale = $this->sales->create([
                    'branch_id' => $data['branch_id'], 'customer_id' => $customer?->id, 'doctor_id' => $doctor?->id, 'user_id' => $userId,
                    'items' => $items, 'discount' => 0, 'payment_method' => $data['payment_method'] ?? 'cash', 'channel' => 'clinic',
                    'sale_date' => $at, 'prefix' => $settings['visit_prefix'] ?? 'CL', 'skip_accounts' => true,
                    'invoice_no' => DocumentNumber::next(\App\Models\Sale::class, 'invoice_no', ($settings['visit_prefix'] ?? 'CL').'M'),
                ]);
                $medicineTotal = (float) $sale->grand_total;
                $medicineCost = (float) $sale->cost_total;
            }

            $discount = min(round((float) ($data['discount'] ?? 0), 2), $fee + $medicineTotal);
            $total = round($fee + $medicineTotal - $discount, 2);
            $paid = round((float) ($data['paid_amount'] ?? $total), 2);
            if ($paid + 0.001 < $total) {
                throw ValidationException::withMessages(['paid_amount' => 'Clinic bills are collected in full. Amount due: '.$total]);
            }
            $split = self::split($total, $doctor, $settings);

            $todayCount = ClinicVisit::whereDate('visit_date', \Illuminate\Support\Carbon::parse($at)->toDateString())->count();
            $visit = ClinicVisit::create([
                'branch_id' => $data['branch_id'],
                'customer_id' => $customer?->id,
                'doctor_id' => $doctor?->id,
                'sale_id' => $sale?->id,
                'user_id' => $userId,
                'visit_no' => DocumentNumber::next(ClinicVisit::class, 'visit_no', $settings['visit_prefix'] ?? 'CL'),
                'token_no' => $todayCount + 1,
                'type' => $split['type'],
                'visit_date' => $at,
                'patient_name' => $patientName,
                'patient_phone' => $customer?->phone ?? ($data['patient_phone'] ?? null),
                'patient_age' => $data['patient_age'] ?? $customer?->age,
                'patient_gender' => $data['patient_gender'] ?? $customer?->gender,
                'complaint' => $data['complaint'] ?? null,
                'prescription' => $data['prescription'] ?? null,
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
                'created_at' => $at,
                'updated_at' => $at,
            ]);
            if ($sale) {
                $sale->forceFill(['clinic_visit_id' => $visit->id])->saveQuietly();
            }

            $this->accounts->receive($visit->payment_method, $total, 'clinic', $visit->visit_no, $visit, $visit->branch_id,
                $doctor ? "Clinic: {$doctor->name}" : 'Clinic counter', $at, null, $userId);
            AuditLog::record('clinic.visit', $visit, "Clinic {$visit->visit_no} {$patientName}: total {$total}".($doctor ? ", doctor {$doctor->name} {$split['doctor_share']}" : ''), $split);

            return $visit;
        });
    }
}

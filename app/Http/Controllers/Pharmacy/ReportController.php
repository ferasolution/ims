<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\AccountEntry;
use App\Models\ClinicVisit;
use App\Models\Expense;
use App\Models\Purchase;
use App\Models\Sale;
use App\Services\Pharmacy\PharmacyReports;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

class ReportController extends Controller
{
    public const TYPES = [
        'combined' => 'Combined (Shop + Clinic)',
        'shop' => 'Shop Profit & Loss',
        'clinic' => 'Clinic Profit & Loss',
        'growth' => 'Monthly Growth',
        'daybook' => 'Day Book',
        'customers' => 'Customer Balances',
        'suppliers' => 'Supplier Balances',
        'expiry' => 'Expiry Report',
    ];

    public function index(Request $request, PharmacyReports $reports, string $type = 'combined')
    {
        abort_unless(isset(self::TYPES[$type]), 404);
        $from = Carbon::parse($request->query('from', now()->startOfMonth()->toDateString()))->startOfDay();
        $to = Carbon::parse($request->query('to', now()->toDateString()))->endOfDay();

        $data = match ($type) {
            'combined' => $reports->combined($from, $to),
            'shop' => $reports->shop($from, $to),
            'clinic' => $reports->clinic($from, $to) + ['slips' => ClinicVisit::completed()->with('doctor:id,name')->whereBetween('visit_date', [$from, $to])->orderBy('visit_date')
                ->get(['id', 'visit_no', 'token_no', 'visit_date', 'patient_name', 'doctor_id', 'doctor_percent', 'type', 'total', 'medicine_cost', 'doctor_share', 'shop_share', 'clinic_share'])],
            'growth' => $reports->growth(),
            'daybook' => $this->daybook(Carbon::parse($request->query('date', now()->toDateString()))),
            'customers' => $reports->customerAging(),
            'suppliers' => $reports->supplierAging(),
            'expiry' => $reports->expiry((int) $request->query('days', $this->setting('expiry_alert_days', 90))),
        };

        return Inertia::render('Pharmacy/Reports', [
            'type' => $type, 'types' => self::TYPES, 'data' => $data,
            'filters' => ['from' => $from->toDateString(), 'to' => $to->toDateString(), 'date' => $request->query('date', now()->toDateString()), 'days' => (int) $request->query('days', $this->setting('expiry_alert_days', 90))],
        ]);
    }

    protected function daybook(Carbon $day): array
    {
        $from = $day->copy()->startOfDay();
        $to = $day->copy()->endOfDay();

        $accounts = Account::orderBy('id')->get()->map(function ($a) use ($from, $to) {
            $opening = $a->balance($from->copy()->subSecond());
            $in = (float) AccountEntry::where('account_id', $a->id)->whereBetween('entry_date', [$from, $to])->sum('amount_in');
            $out = (float) AccountEntry::where('account_id', $a->id)->whereBetween('entry_date', [$from, $to])->sum('amount_out');

            return ['name' => $a->name, 'opening' => $opening, 'in' => $in, 'out' => $out, 'closing' => round($opening + $in - $out, 2)];
        });

        return [
            'date' => $day->toDateString(),
            'accounts' => $accounts,
            'sales' => Sale::with('customer:id,name')->whereBetween('sale_date', [$from, $to])->where('channel', '!=', 'clinic')->orderBy('sale_date')->get(['id', 'invoice_no', 'customer_id', 'sale_date', 'grand_total', 'paid_amount', 'payment_method', 'branch_id']),
            'visits' => ClinicVisit::completed()->with('doctor:id,name')->whereBetween('visit_date', [$from, $to])->orderBy('visit_date')->get(['id', 'visit_no', 'token_no', 'patient_name', 'doctor_id', 'type', 'fee', 'medicine_total', 'total', 'doctor_share', 'shop_share', 'clinic_share']),
            'purchases' => Purchase::with('supplier:id,name,company')->where('purchase_date', $day->toDateString())->get(['id', 'reference', 'supplier_id', 'grand_total', 'paid_amount', 'is_market']),
            'expenses' => Expense::where('expense_date', $day->toDateString())->get(['id', 'category', 'amount', 'description']),
            'entries' => AccountEntry::with('account:id,name')->whereBetween('entry_date', [$from, $to])->orderBy('entry_date')->get(),
        ];
    }
}

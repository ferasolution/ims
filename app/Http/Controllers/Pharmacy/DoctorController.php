<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\ClinicVisit;
use App\Models\Doctor;
use App\Models\DoctorPayout;
use App\Models\User;
use App\Services\AccountService;
use App\Services\Pharmacy\PharmacyReports;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class DoctorController extends Controller
{
    public function index(PharmacyReports $reports)
    {
        return Inertia::render('Pharmacy/Doctors', [
            'doctors' => $reports->doctorPayable(),
            'payouts' => DoctorPayout::with(['doctor:id,name', 'account:id,name', 'user:id,name'])->latest('payout_date')->latest('id')->limit(30)->get(),
            'accounts' => Account::where('is_active', true)->get(['id', 'name', 'type']),
            'users' => User::where('tenant_id', $this->tenant()->id)->orderBy('name')->get(['id', 'name']),
            'defaultShare' => (float) $this->setting('doctor_share_percent', 60),
        ]);
    }

    public function store(Request $request)
    {
        Doctor::create($this->validated($request));

        return back()->with('success', 'Doctor added.');
    }

    public function update(Request $request, Doctor $doctor)
    {
        $doctor->update($this->validated($request) + ['is_active' => $request->boolean('is_active', true)]);

        return back()->with('success', 'Doctor updated.');
    }

    public function payout(Request $request, Doctor $doctor, AccountService $accounts)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'account_id' => ['required', Rule::exists('accounts', 'id')->where('tenant_id', $tid)],
            'payout_date' => ['required', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        DB::transaction(function () use ($data, $doctor, $accounts) {
            $p = DoctorPayout::create($data + ['doctor_id' => $doctor->id, 'user_id' => auth()->id()]);
            $accounts->pay(null, (float) $data['amount'], 'doctor_payout', 'DP-'.$p->id, $p, null, "Paid to {$doctor->name}", $data['payout_date'], (int) $data['account_id']);
        });

        return back()->with('success', "Payment to {$doctor->name} recorded.");
    }

    protected function validated(Request $request): array
    {
        $tid = $this->tenant()->id;

        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'qualification' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'fee' => ['required', 'numeric', 'min:0'],
            'share_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'user_id' => ['nullable', Rule::exists('users', 'id')->where('tenant_id', $tid)],
        ]);
    }
}

<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Drawing;
use App\Models\Partner;
use App\Services\AccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class PartnerController extends Controller
{
    public function index()
    {
        $partners = Partner::orderByDesc('share_percent')->get()->map(fn ($p) => $p->toArray() + [
            'drawn_month' => (float) Drawing::where('partner_id', $p->id)->where('drawing_date', '>=', now()->startOfMonth()->toDateString())->sum('amount'),
            'drawn_total' => (float) Drawing::where('partner_id', $p->id)->sum('amount'),
        ]);

        return Inertia::render('Pharmacy/Partners', [
            'partners' => $partners,
            'drawings' => Drawing::with(['partner:id,name', 'account:id,name', 'user:id,name'])->latest('drawing_date')->latest('id')->limit(40)->get(),
            'accounts' => Account::where('is_active', true)->get(['id', 'name']),
        ]);
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'partners' => ['required', 'array', 'min:1'],
            'partners.*.id' => ['nullable', 'integer'],
            'partners.*.name' => ['required', 'string', 'max:120'],
            'partners.*.role' => ['required', 'in:owner,partner,investor,promoter,lender'],
            'partners.*.share_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'partners.*.phone' => ['nullable', 'string', 'max:40'],
            'partners.*.agreement' => ['nullable', 'string', 'max:191'],
        ]);
        $sum = array_sum(array_column($data['partners'], 'share_percent'));
        if (abs($sum - 100) > 0.001) {
            throw ValidationException::withMessages(['partners' => "Shares must add up to 100% (now {$sum}%)."]);
        }
        DB::transaction(function () use ($data) {
            $keep = [];
            foreach ($data['partners'] as $p) {
                $row = ! empty($p['id']) ? Partner::find($p['id']) : null;
                $attrs = collect($p)->except('id')->all() + ['is_active' => true];
                if ($row) {
                    $row->update($attrs);
                } else {
                    $row = Partner::create($attrs);
                }
                $keep[] = $row->id;
            }
            Partner::whereNotIn('id', $keep)->update(['is_active' => false, 'share_percent' => 0]);
        });

        return back()->with('success', 'Profit sharing saved.');
    }

    public function drawing(Request $request, AccountService $accounts)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'partner_id' => ['required', Rule::exists('partners', 'id')->where('tenant_id', $tid)],
            'account_id' => ['required', Rule::exists('accounts', 'id')->where('tenant_id', $tid)],
            'amount' => ['required', 'numeric', 'min:1'],
            'drawing_date' => ['required', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        DB::transaction(function () use ($data, $accounts) {
            $d = Drawing::create($data + ['user_id' => auth()->id()]);
            $accounts->pay(null, (float) $data['amount'], 'drawing', 'DRW-'.$d->id, $d, null, 'Drawing: '.$d->partner->name, $data['drawing_date'], (int) $data['account_id']);
        });

        return back()->with('success', 'Drawing recorded.');
    }
}

<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\AccountEntry;
use App\Services\AccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class AccountController extends Controller
{
    public function index()
    {
        $accounts = Account::orderByDesc('is_default')->orderBy('id')->get()->map(fn ($a) => $a->toArray() + [
            'balance' => $a->balance(),
            'today_in' => (float) AccountEntry::where('account_id', $a->id)->whereDate('entry_date', now()->toDateString())->sum('amount_in'),
            'today_out' => (float) AccountEntry::where('account_id', $a->id)->whereDate('entry_date', now()->toDateString())->sum('amount_out'),
        ]);

        return Inertia::render('Pharmacy/Accounts/Index', [
            'accounts' => $accounts,
            'recent' => AccountEntry::with(['account:id,name', 'user:id,name'])->latest('entry_date')->latest('id')->limit(25)->get(),
        ]);
    }

    public function show(Request $request, Account $account)
    {
        $from = $request->query('from', now()->startOfMonth()->toDateString());
        $to = $request->query('to', now()->toDateString());
        $opening = $account->balance(\Illuminate\Support\Carbon::parse($from)->subSecond());
        $entries = AccountEntry::with('user:id,name')->where('account_id', $account->id)
            ->whereBetween('entry_date', [\Illuminate\Support\Carbon::parse($from)->startOfDay(), \Illuminate\Support\Carbon::parse($to)->endOfDay()])
            ->orderBy('entry_date')->orderBy('id')->get();
        $run = $opening;
        $rows = $entries->map(function ($e) use (&$run) {
            $run = round($run + $e->amount_in - $e->amount_out, 2);

            return $e->toArray() + ['running' => $run];
        });

        return Inertia::render('Pharmacy/Accounts/Show', [
            'account' => $account, 'rows' => $rows->reverse()->values(), 'opening' => $opening, 'closing' => $run,
            'filters' => ['from' => $from, 'to' => $to],
            'accounts' => Account::where('is_active', true)->where('id', '!=', $account->id)->get(['id', 'name']),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'type' => ['required', 'in:cash,bank,wallet'],
            'account_no' => ['nullable', 'string', 'max:60'],
            'opening_balance' => ['nullable', 'numeric'],
        ]);
        Account::create($data + ['opening_balance' => $data['opening_balance'] ?? 0]);

        return back()->with('success', 'Account added.');
    }

    public function transfer(Request $request)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'from_account_id' => ['required', Rule::exists('accounts', 'id')->where('tenant_id', $tid)],
            'to_account_id' => ['required', 'different:from_account_id', Rule::exists('accounts', 'id')->where('tenant_id', $tid)],
            'amount' => ['required', 'numeric', 'min:1'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        DB::transaction(function () use ($data) {
            $svc = app(AccountService::class);
            $ref = 'TRF-'.now()->format('ymdHis');
            $svc->pay(null, (float) $data['amount'], 'transfer_out', $ref, null, null, $data['note'] ?? 'Transfer to another account', null, (int) $data['from_account_id']);
            $svc->receive(null, (float) $data['amount'], 'transfer_in', $ref, null, null, $data['note'] ?? 'Transfer from another account', null, (int) $data['to_account_id']);
            \App\Models\AuditLog::record('account.transfer', null, "Moved {$data['amount']} between accounts", $data);
        });

        return back()->with('success', 'Transfer recorded.');
    }

    public function adjust(Request $request, Account $account)
    {
        $data = $request->validate(['direction' => ['required', 'in:in,out'], 'amount' => ['required', 'numeric', 'min:1'], 'note' => ['required', 'string', 'max:191']]);
        $svc = app(AccountService::class);
        $data['direction'] === 'in'
            ? $svc->receive(null, (float) $data['amount'], 'adjustment', 'ADJ', null, null, $data['note'], null, $account->id)
            : $svc->pay(null, (float) $data['amount'], 'adjustment', 'ADJ', null, null, $data['note'], null, $account->id);
        \App\Models\AuditLog::record('account.adjustment', $account, "Manual {$data['direction']} {$data['amount']}: {$data['note']}", $data);

        return back()->with('success', 'Entry added.');
    }
}

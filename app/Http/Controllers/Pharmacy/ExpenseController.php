<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\AccountEntry;
use App\Models\Branch;
use App\Models\Expense;
use App\Services\AccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ExpenseController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->only(['category', 'branch', 'from', 'to']);
        $from = $filters['from'] ?? now()->startOfMonth()->toDateString();
        $to = $filters['to'] ?? now()->toDateString();
        $base = Expense::whereBetween('expense_date', [$from, $to])
            ->when($filters['category'] ?? null, fn ($q, $v) => $q->where('category', $v))
            ->when($filters['branch'] ?? null, fn ($q, $v) => $q->where('branch_id', $v));

        return Inertia::render('Pharmacy/Expenses', [
            'expenses' => (clone $base)->with(['account:id,name', 'branch:id,name', 'user:id,name'])->latest('expense_date')->latest('id')->paginate(25)->withQueryString(),
            'byCategory' => (clone $base)->groupBy('category')->selectRaw('category, SUM(amount) as total')->orderByDesc('total')->get(),
            'total' => (float) (clone $base)->sum('amount'),
            'recurring' => $this->setting('recurring_expenses', []),
            'filters' => $filters + ['from' => $from, 'to' => $to],
            'categories' => Expense::CATEGORIES,
            'accounts' => Account::where('is_active', true)->get(['id', 'name', 'type']),
            'branches' => Branch::orderBy('id')->get(['id', 'name', 'kind']),
        ]);
    }

    public function store(Request $request, AccountService $accounts)
    {
        $tid = $this->tenant()->id;
        $data = $request->validate([
            'category' => ['required', 'string', 'max:60'],
            'expense_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:1'],
            'description' => ['nullable', 'string', 'max:191'],
            'branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $tid)],
            'account_id' => ['required', Rule::exists('accounts', 'id')->where('tenant_id', $tid)],
        ]);
        DB::transaction(function () use ($data, $accounts) {
            $e = Expense::create($data + ['user_id' => auth()->id()]);
            $accounts->pay(null, (float) $data['amount'], 'expense', 'EXP-'.$e->id, $e, (int) $data['branch_id'], $data['category'].(! empty($data['description']) ? ': '.$data['description'] : ''), $data['expense_date'], (int) $data['account_id']);
        });

        return back()->with('success', 'Expense recorded.');
    }

    public function destroy(Expense $expense)
    {
        DB::transaction(function () use ($expense) {
            AccountEntry::where('source_type', Expense::class)->where('source_id', $expense->id)->delete();
            $expense->delete(); // the delete itself is kept in the activity log
        });

        return back()->with('success', 'Expense removed. The removal is kept in the activity log.');
    }

    public function recurring(Request $request)
    {
        $data = $request->validate([
            'recurring' => ['present', 'array'],
            'recurring.*.name' => ['required', 'string', 'max:60'],
            'recurring.*.amount' => ['required', 'numeric', 'min:0'],
            'recurring.*.branch' => ['required', 'in:shop,clinic,both'],
        ]);
        $tenant = $this->tenant();
        $tenant->settings = array_merge($tenant->allSettings(), ['recurring_expenses' => array_values($data['recurring'])]);
        $tenant->save();

        return back()->with('success', 'Fixed monthly expenses saved. They are deducted automatically in profit reports.');
    }
}

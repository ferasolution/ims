<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Stock;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class BranchController extends Controller
{
    public function index()
    {
        $branches = Branch::orderBy('id')->get();
        $users = User::where('tenant_id', $this->tenant()->id)->groupBy('branch_id')->selectRaw('branch_id, COUNT(*) as c')->pluck('c', 'branch_id');
        $value = Stock::join('products', 'products.id', '=', 'stocks.product_id')->groupBy('stocks.branch_id')
            ->selectRaw('stocks.branch_id, SUM(stocks.quantity * products.cost_price) as v')->pluck('v', 'branch_id');
        $branches->each(function ($b) use ($users, $value) {
            $b->users_count = (int) ($users[$b->id] ?? 0);
            $b->stock_value = round((float) ($value[$b->id] ?? 0), 2);
        });

        return Inertia::render('Branches/Index', ['branches' => $branches, 'limit' => $this->tenant()->plan?->max_branches]);
    }

    public function store(Request $request)
    {
        $plan = $this->tenant()->plan;
        if ($plan && Branch::where('is_locked', false)->count() >= $plan->max_branches) {
            return back()->with('error', "Your {$plan->name} plan allows {$plan->max_branches} branch(es). Upgrade to add more.");
        }
        Branch::create($this->validated($request) + ['is_active' => true]);

        return back()->with('success', 'Branch created.');
    }

    public function update(Request $request, Branch $branch)
    {
        if ($branch->is_locked) {
            return back()->with('error', 'This branch is locked on your plan. Contact Fera Solution to activate it.');
        }
        $data = $this->validated($request);
        $data['is_active'] = $request->boolean('is_active', true);
        if (! $data['is_active'] && Branch::where('is_active', true)->count() <= 1) {
            return back()->with('error', 'At least one branch must stay active.');
        }
        $branch->update($data);

        return back()->with('success', 'Branch updated.');
    }

    public function destroy(Branch $branch)
    {
        $hasData = DB::table('sales')->where('branch_id', $branch->id)->exists()
            || DB::table('purchases')->where('branch_id', $branch->id)->exists()
            || Stock::where('branch_id', $branch->id)->where('quantity', '!=', 0)->exists();
        if ($hasData) {
            return back()->with('error', 'This branch has stock or transactions. Deactivate it instead.');
        }
        if (Branch::count() <= 1) {
            return back()->with('error', 'You need at least one branch.');
        }
        $branch->delete();

        return back()->with('success', 'Branch deleted.');
    }

    public function switch(Request $request)
    {
        abort_unless($request->user()->canAccessAllBranches(), 403);
        $branch = Branch::where('is_active', true)->where('is_locked', false)->findOrFail($request->integer('branch_id'));
        $request->session()->put('branch_id', $branch->id);

        return back()->with('success', "Now working in {$branch->name}.");
    }

    protected function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:191'],
            'address' => ['nullable', 'string', 'max:191'],
            'kind' => ['nullable', 'in:shop,clinic'],
        ]) + ['kind' => $request->input('kind', 'shop') ?: 'shop'];
    }
}

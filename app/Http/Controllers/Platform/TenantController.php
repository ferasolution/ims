<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Plan;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;

class TenantController extends Controller
{
    public function index(Request $request)
    {
        $tenants = Tenant::with('plan:id,name,price_monthly')
            ->withCount('users')
            ->when($request->query('search'), fn ($q, $v) => $q->where(fn ($w) => $w->where('name', 'like', "%{$v}%")->orWhere('slug', 'like', "%{$v}%")->orWhere('email', 'like', "%{$v}%")))
            ->when($request->query('status'), fn ($q, $v) => $q->where('status', $v))
            ->latest()->paginate(20)->withQueryString();

        return Inertia::render('Platform/Tenants', ['tenants' => $tenants, 'filters' => $request->only(['search', 'status'])]);
    }

    public function show(Tenant $tenant)
    {
        $tenant->load('plan');

        return Inertia::render('Platform/TenantShow', [
            'tenant' => $tenant,
            'users' => User::with('role:id,name')->where('tenant_id', $tenant->id)->orderBy('name')->get(),
            'branches' => Branch::withoutGlobalScopes()->where('tenant_id', $tenant->id)->orderBy('id')->get(['id', 'name', 'is_active', 'is_locked']),
            'plans' => Plan::orderBy('sort')->get(['id', 'name', 'price_monthly']),
            'usage' => [
                'branches' => Branch::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count(),
                'products' => Product::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count(),
                'sales' => Sale::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count(),
                'sales_total' => (float) Sale::withoutGlobalScopes()->where('tenant_id', $tenant->id)->sum('grand_total'),
            ],
        ]);
    }

    public function update(Request $request, Tenant $tenant)
    {
        $data = $request->validate([
            'status' => ['required', 'in:trial,active,suspended'],
            'plan_id' => ['nullable', 'exists:plans,id'],
            'trial_ends_at' => ['nullable', 'date'],
        ]);
        $tenant->update($data);

        return back()->with('success', 'Store updated.');
    }

    public function destroy(Request $request, Tenant $tenant)
    {
        $request->validate(['confirm' => ['required', 'in:'.$tenant->slug]], ['confirm.in' => 'Type the store URL exactly to confirm.']);
        $tenant->delete();

        return redirect()->route('platform.tenants.index')->with('success', 'Store and all its data deleted.');
    }

    public function toggleBranchLock(Branch $branch)
    {
        $branch->update(['is_locked' => ! $branch->is_locked]);

        return back()->with('success', $branch->is_locked ? "{$branch->name} locked." : "{$branch->name} unlocked.");
    }

    public function resetPassword(Request $request, User $user)
    {
        $data = $request->validate(['password' => ['required', 'string', 'min:8']]);
        $user->update(['password' => $data['password']]);

        return back()->with('success', "Password reset for {$user->email}.");
    }
}

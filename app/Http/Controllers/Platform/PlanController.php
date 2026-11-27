<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class PlanController extends Controller
{
    public function index()
    {
        return Inertia::render('Platform/Plans', ['plans' => Plan::withCount('tenants')->orderBy('sort')->get()]);
    }

    public function store(Request $request)
    {
        Plan::create($this->validated($request));

        return back()->with('success', 'Plan created.');
    }

    public function update(Request $request, Plan $plan)
    {
        $plan->update($this->validated($request, $plan));

        return back()->with('success', 'Plan updated.');
    }

    public function destroy(Plan $plan)
    {
        if ($plan->tenants()->exists()) {
            return back()->with('error', 'Stores are using this plan. Deactivate it instead.');
        }
        $plan->delete();

        return back()->with('success', 'Plan deleted.');
    }

    protected function validated(Request $request, ?Plan $plan = null): array
    {
        $request->merge(['slug' => Str::slug($request->input('slug') ?: $request->input('name'))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'slug' => ['required', 'string', 'max:60', Rule::unique('plans', 'slug')->ignore($plan?->id)],
            'price_monthly' => ['required', 'numeric', 'min:0'],
            'max_branches' => ['required', 'integer', 'min:1'],
            'max_users' => ['required', 'integer', 'min:1'],
            'max_products' => ['required', 'integer', 'min:1'],
            'features' => ['array'],
            'features.*' => ['string', 'max:120'],
            'is_popular' => ['boolean'],
            'is_active' => ['boolean'],
            'sort' => ['nullable', 'integer'],
        ]);
        $data['features'] = array_values(array_filter($data['features'] ?? []));
        $data['sort'] ??= 0;

        return $data;
    }
}

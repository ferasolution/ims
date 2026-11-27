<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Services\TenantProvisioner;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class RegisterController extends Controller
{
    public const RESERVED = ['login', 'logout', 'register', 'platform', 'home', 'install', 'deploy', 'up', 'api', 'admin', 'uploads', 'build', 'public', 'storage', 'demo-store', 'www', 'mail', 'support', 'help', 'pricing'];

    public function show(Request $request)
    {
        return Inertia::render('Auth/Register', [
            'plans' => Plan::where('is_active', true)->orderBy('sort')->get(['id', 'name', 'price_monthly', 'slug']),
            'selectedPlan' => $request->query('plan'),
        ]);
    }

    public function store(Request $request, TenantProvisioner $provisioner)
    {
        $request->merge(['slug' => Str::slug((string) $request->input('slug'))]);

        $data = $request->validate([
            'business_name' => ['required', 'string', 'max:120'],
            'slug' => ['required', 'string', 'min:3', 'max:40', 'regex:/^[a-z0-9][a-z0-9-]+$/', 'unique:tenants,slug', Rule::notIn(self::RESERVED)],
            'phone' => ['nullable', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:191', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'plan_id' => ['nullable', 'exists:plans,id'],
        ], [], ['slug' => 'store URL']);

        $plan = isset($data['plan_id']) ? Plan::find($data['plan_id']) : Plan::where('is_active', true)->orderBy('sort')->first();

        $result = $provisioner->provision(
            ['name' => $data['business_name'], 'slug' => $data['slug'], 'phone' => $data['phone'] ?? null, 'email' => $data['email']],
            ['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password'], 'phone' => $data['phone'] ?? null],
            $plan,
        );

        Auth::login($result['admin']);
        $request->session()->regenerate();

        return redirect('/'.$result['tenant']->slug.'/dashboard')->with('success', 'Welcome to Fera StockPro! Your 14-day free trial has started.');
    }
}

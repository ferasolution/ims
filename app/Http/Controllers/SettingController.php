<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

class SettingController extends Controller
{
    public function index()
    {
        $tenant = $this->tenant()->load('plan');

        return Inertia::render('Settings/Index', [
            'business' => $tenant->only(['name', 'email', 'phone', 'address', 'slug', 'status']),
            'logo' => $tenant->logo ? '/uploads/'.$tenant->logo : null,
            'settings' => $tenant->allSettings(),
            'plan' => $tenant->plan,
            'trialEndsAt' => $tenant->trial_ends_at?->toDateString(),
        ]);
    }

    public function update(Request $request)
    {
        $tenant = $this->tenant();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:191'],
            'logo' => ['nullable', 'image', 'max:1024'],
            'settings.currency_symbol' => ['required', 'string', 'max:5'],
            'settings.default_tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'settings.invoice_prefix' => ['required', 'alpha_dash', 'max:10'],
            'settings.purchase_prefix' => ['required', 'alpha_dash', 'max:10'],
            'settings.receipt_footer' => ['nullable', 'string', 'max:191'],
            'settings.low_stock_alerts' => ['boolean'],
        ]);

        if ($request->hasFile('logo')) {
            if ($tenant->logo) {
                Storage::disk('public')->delete($tenant->logo);
            }
            $tenant->logo = $request->file('logo')->store('logos', 'public');
        }

        $tenant->fill(collect($data)->only(['name', 'email', 'phone', 'address'])->all());
        $tenant->settings = array_merge($tenant->allSettings(), $data['settings'] ?? []);
        $tenant->save();

        return back()->with('success', 'Settings saved.');
    }
}

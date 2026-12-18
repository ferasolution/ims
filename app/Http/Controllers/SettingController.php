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
            'jewellery' => $tenant->isJewellery(),
            'pharmacy' => $tenant->isPharmacy(),
            'branches' => \App\Models\Branch::orderBy('id')->get(['id', 'name', 'is_locked']),
        ]);
    }

    public function update(Request $request)
    {
        $tenant = $this->tenant();
        $data = $request->validate(array_merge([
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
            'settings.tagline' => ['nullable', 'string', 'max:120'],
            'settings.receipt_terms' => ['nullable', 'string', 'max:1000'],
            'settings.low_stock_alerts' => ['boolean'],
        ], $tenant->isJewellery() ? [
            'settings.currency_decimals' => ['required', 'integer', 'min:0', 'max:2'],
            'settings.timezone' => ['required', 'timezone'],
            'settings.item_prefix' => ['required', 'alpha_dash', 'max:10'],
            'settings.tola_g' => ['required', 'numeric', 'gt:0'],
            'settings.masha_g' => ['required', 'numeric', 'gt:0'],
            'settings.ratti_g' => ['required', 'numeric', 'gt:0'],
            'settings.point_g' => ['required', 'numeric', 'gt:0'],
            'settings.weight_decimals' => ['required', 'integer', 'min:0', 'max:6'],
            'settings.default_weight_unit' => ['required', 'in:g,tola,masha,ratti'],
            'settings.pricing_method' => ['required', 'in:fine,karat,metals'],
            'settings.default_making_type' => ['required', 'in:fixed,percent,per_gram,per_piece'],
            'settings.default_making_value' => ['required', 'numeric', 'min:0'],
            'settings.default_wastage_type' => ['required', 'in:percent,weight'],
            'settings.default_wastage_value' => ['required', 'numeric', 'min:0'],
            'settings.old_gold_deduction_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'settings.invoice_terms' => ['nullable', 'string', 'max:1000'],
        ] : [], $tenant->isPharmacy() ? [
            'settings.currency_decimals' => ['required', 'integer', 'min:0', 'max:2'],
            'settings.timezone' => ['required', 'timezone'],
            'settings.visit_prefix' => ['required', 'alpha_dash', 'max:10'],
            'settings.expiry_alert_days' => ['required', 'integer', 'min:1', 'max:730'],
            'settings.doctor_share_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'settings.counter_shop_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'settings.whatsapp_country_code' => ['required', 'digits_between:1,4'],
            'settings.shop_whatsapp' => ['nullable', 'string', 'max:30'],
            'settings.loose_sizes' => ['array'],
            'settings.loose_sizes.*.label' => ['required', 'string', 'max:20'],
            'settings.loose_sizes.*.qty' => ['required', 'numeric', 'min:0.001'],
            'settings.loose_sizes.*.unit' => ['required', 'in:ml,tab,g,drop,pill'],
        ] : []));
        if ($tenant->isJewellery() || $tenant->isPharmacy()) {
            \App\Models\AuditLog::record('settings.updated', $tenant, 'Store settings changed', ['settings' => $data['settings'] ?? []]);
        }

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

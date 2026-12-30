<?php

namespace App\Http\Middleware;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Stock;
use App\Support\Tenancy;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        return array_merge(parent::share($request), [
            'appName' => config('app.name'),
            'auth' => fn () => $this->authData($request),
            'tenant' => fn () => $this->tenantData(),
            'flash' => fn () => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
            ],
        ]);
    }

    protected function authData(Request $request): ?array
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        return [
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role?->name ?? ($user->is_platform_admin ? 'Platform Owner' : null),
                'is_platform_admin' => (bool) $user->is_platform_admin,
                'all_branches' => $user->canAccessAllBranches(),
                'is_owner' => $user->isOwner(),
            ],
            'permissions' => $user->permissionList(),
        ];
    }

    protected function tenantData(): ?array
    {
        $tenancy = app(Tenancy::class);
        $tenant = $tenancy->tenant();
        if (! $tenant) {
            return null;
        }

        $branchId = $tenancy->branchId();
        $jewellery = $tenant->isJewellery();
        $lowStock = $branchId && ! $jewellery
            ? Stock::where('branch_id', $branchId)
                ->join('products', 'products.id', '=', 'stocks.product_id')
                ->where('products.is_active', true)
                ->whereColumn('stocks.quantity', '<=', 'products.alert_quantity')
                ->count()
            : 0;

        return [
            'id' => $tenant->id,
            'name' => $tenant->name,
            'slug' => $tenant->slug,
            'logo' => $tenant->logo ? '/uploads/'.$tenant->logo : null,
            'status' => $tenant->status,
            'plan' => $tenant->plan?->name,
            'trial_days_left' => $tenant->trialDaysLeft(),
            'settings' => $tenant->allSettings(),
            'branch' => $tenancy->branch()?->only(['id', 'name', 'code', 'address', 'phone']),
            'branches' => Branch::where('is_active', true)->where('is_locked', false)->orderBy('id')->get(['id', 'name', 'code']),
            'locked_branches' => Branch::where('is_locked', true)->orderBy('id')->pluck('name'),
            'low_stock_count' => $lowStock,
            'business_type' => $tenant->business_type,
            'expiring_count' => $tenant->isPharmacy() ? \App\Models\ProductBatch::where('quantity', '>', 0)->whereNotNull('exp_date')
                ->where('exp_date', '<=', now()->addDays((int) $tenant->setting('expiry_alert_days', 90))->toDateString())->count() : 0,
            'clinic_waiting' => $tenant->isPharmacy() && \App\Services\Pharmacy\ClinicService::hasWorkflow() ? \App\Models\ClinicVisit::where('status', 'waiting')->count() : 0,
            'followups_due' => $tenant->isPharmacy() && \App\Services\Pharmacy\ClinicService::hasWorkflow() ? \App\Models\ClinicVisit::completed()->whereNull('reminder_sent_at')
                ->whereBetween('follow_up_date', [now()->subDays(7)->toDateString(), now()->addDay()->toDateString()])->count() : 0,
            'whatsapp_connected' => \App\Services\WhatsApp\AutoSender::connected($tenant),
            'branch_kind' => $tenancy->branch()?->kind,
            'rates' => $jewellery ? \App\Support\Jewellery\RateSheet::fromRate(\App\Models\MetalRate::current(), $tenant->allSettings()) : null,
        ];
    }
}

<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $tenants = Tenant::with('plan:id,name,price_monthly')->get();
        $active = $tenants->where('status', 'active');

        $signups = Tenant::where('created_at', '>=', now()->subMonths(5)->startOfMonth())
            ->get(['created_at'])->groupBy(fn ($t) => $t->created_at->format('M Y'))->map->count();
        $chart = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = now()->subMonths($i)->format('M Y');
            $chart[] = ['month' => $m, 'signups' => (int) ($signups[$m] ?? 0)];
        }

        $dbOk = true;
        try {
            DB::select('select 1');
        } catch (\Throwable) {
            $dbOk = false;
        }

        return Inertia::render('Platform/Dashboard', [
            'stats' => [
                'tenants' => $tenants->count(),
                'active' => $active->count(),
                'trial' => $tenants->where('status', 'trial')->count(),
                'suspended' => $tenants->where('status', 'suspended')->count(),
                'mrr' => round($active->sum(fn ($t) => (float) ($t->plan?->price_monthly ?? 0)), 2),
                'users' => User::whereNotNull('tenant_id')->count(),
                'sales_volume' => (float) Sale::withoutGlobalScopes()->where('sale_date', '>=', now()->startOfMonth())->sum('grand_total'),
            ],
            'chart' => $chart,
            'recent' => Tenant::with('plan:id,name')->latest()->limit(8)->get(['id', 'name', 'slug', 'status', 'plan_id', 'created_at']),
            'plans' => Plan::withCount('tenants')->orderBy('sort')->get(['id', 'name', 'price_monthly']),
            'system' => [
                'php' => PHP_VERSION,
                'laravel' => app()->version(),
                'database' => $dbOk ? 'Connected' : 'Error',
                'environment' => app()->environment(),
                'disk_free_gb' => @disk_free_space(base_path()) ? round(disk_free_space(base_path()) / 1073741824, 1) : null,
                'timezone' => config('app.timezone'),
            ],
        ]);
    }
}

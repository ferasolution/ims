<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\Stock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        if ($this->tenant()->isJewellery()) {
            return app(\App\Http\Controllers\Jewellery\DashboardController::class)->index();
        }

        $branchId = $this->branchId();
        $today = now()->startOfDay();
        $monthStart = now()->startOfMonth();

        $sales = fn () => Sale::where('branch_id', $branchId);

        $todaySales = $sales()->where('sale_date', '>=', $today);
        $monthSales = $sales()->where('sale_date', '>=', $monthStart);
        $monthReturns = SaleReturn::where('branch_id', $branchId)->where('return_date', '>=', $monthStart->toDateString())->sum('total');

        $monthRevenue = (float) (clone $monthSales)->sum(DB::raw('subtotal - discount'));
        $monthCost = (float) (clone $monthSales)->sum('cost_total');

        $stats = [
            'today_sales' => (float) (clone $todaySales)->sum('grand_total'),
            'today_orders' => (clone $todaySales)->count(),
            'month_sales' => (float) (clone $monthSales)->sum('grand_total'),
            'month_profit' => round($monthRevenue - $monthCost, 2),
            'month_returns' => (float) $monthReturns,
            'month_purchases' => (float) Purchase::where('branch_id', $branchId)->where('purchase_date', '>=', $monthStart->toDateString())->sum('grand_total'),
            'stock_value' => (float) Stock::where('stocks.branch_id', $branchId)
                ->join('products', 'products.id', '=', 'stocks.product_id')
                ->sum(DB::raw('stocks.quantity * products.cost_price')),
            'products' => Product::where('is_active', true)->count(),
            'receivables' => (float) $sales()->where('payment_status', '!=', 'paid')->sum(DB::raw('grand_total - paid_amount')),
        ];

        // Last 30 days chart
        $from = now()->subDays(29)->startOfDay();
        $daily = $sales()->where('sale_date', '>=', $from)
            ->selectRaw('DATE(sale_date) as day, SUM(grand_total) as total, COUNT(*) as orders, SUM(subtotal - discount - cost_total) as profit')
            ->groupBy('day')->get()->keyBy(fn ($r) => (string) $r->day);
        $chart = [];
        for ($d = $from->copy(); $d->lte(now()); $d->addDay()) {
            $key = $d->toDateString();
            $row = $daily->get($key);
            $chart[] = [
                'date' => $d->format('M j'),
                'sales' => round((float) ($row->total ?? 0), 2),
                'profit' => round((float) ($row->profit ?? 0), 2),
                'orders' => (int) ($row->orders ?? 0),
            ];
        }

        $topProducts = SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->where('sales.tenant_id', $this->tenant()->id)
            ->where('sales.branch_id', $branchId)
            ->where('sales.sale_date', '>=', $monthStart)
            ->groupBy('products.id', 'products.name')
            ->selectRaw('products.name, SUM(sale_items.quantity) as qty, SUM(sale_items.subtotal) as revenue')
            ->orderByDesc('revenue')->limit(6)->get();

        $lowStock = Stock::where('stocks.branch_id', $branchId)
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('products.is_active', true)
            ->whereColumn('stocks.quantity', '<=', 'products.alert_quantity')
            ->orderBy('stocks.quantity')
            ->limit(8)
            ->get(['products.id', 'products.name', 'products.sku', 'stocks.quantity', 'products.alert_quantity']);

        $paymentMix = (clone $monthSales)->groupBy('payment_method')
            ->selectRaw('payment_method, SUM(grand_total) as total')->get();

        $recent = $sales()->with('customer:id,name')->latest('sale_date')->limit(6)
            ->get(['id', 'invoice_no', 'customer_id', 'sale_date', 'grand_total', 'payment_status', 'channel']);

        $branchCompare = [];
        if ($request->user()->canAccessAllBranches()) {
            $totals = Sale::where('sale_date', '>=', $monthStart)->groupBy('branch_id')
                ->selectRaw('branch_id, SUM(grand_total) as total')->pluck('total', 'branch_id');
            $branchCompare = Branch::where('is_active', true)->get(['id', 'name'])
                ->map(fn ($b) => ['name' => $b->name, 'total' => round((float) ($totals[$b->id] ?? 0), 2)]);
        }

        $pharmacy = null;
        if ($this->tenant()->isPharmacy()) {
            // receivables include opening balances, on-account payments and returns
            $stats['receivables'] = (float) app(\App\Services\Pharmacy\PharmacyReports::class)->customerAging()['total'];
            $days = (int) $this->setting('expiry_alert_days', 90);
            $visits = \App\Models\ClinicVisit::completed()->whereDate('visit_date', now()->toDateString())
                ->selectRaw("COUNT(*) as n, SUM(CASE WHEN type='consultation' THEN 1 ELSE 0 END) as consults, COALESCE(SUM(fee),0) as fees, COALESCE(SUM(total),0) as total, COALESCE(SUM(doctor_share),0) as doctor")->first();
            $pharmacy = [
                'clinic_today' => $visits,
                'expiring' => \App\Models\ProductBatch::where('quantity', '>', 0)->whereNotNull('exp_date')->whereBetween('exp_date', [now()->toDateString(), now()->addDays($days)->toDateString()])->count(),
                'expired' => \App\Models\ProductBatch::where('quantity', '>', 0)->whereNotNull('exp_date')->where('exp_date', '<', now()->toDateString())->count(),
                'accounts' => \App\Models\Account::where('is_active', true)->get()->map(fn ($a) => ['id' => $a->id, 'name' => $a->name, 'type' => $a->type, 'balance' => $a->balance()]),
                'expenses_month' => (float) \App\Models\Expense::where('expense_date', '>=', now()->startOfMonth()->toDateString())->sum('amount'),
                'doctor_payable' => collect(app(\App\Services\Pharmacy\PharmacyReports::class)->doctorPayable())->sum('payable'),
                'supplier_due' => (float) app(\App\Services\Pharmacy\PharmacyReports::class)->supplierAging()['total'],
                'month_net' => app(\App\Services\Pharmacy\PharmacyReports::class)->combined(now()->startOfMonth(), now())['summary']['net'],
            ];
        }

        // counter staff (no report access) do not see monthly sales and profit
        $finance = \Illuminate\Support\Facades\Gate::allows('reports.view');
        if (! $finance) {
            $stats['month_sales'] = $stats['month_profit'] = $stats['month_returns'] = null;
            if ($pharmacy) {
                $pharmacy['month_net'] = null;
            }
        }

        return Inertia::render('Dashboard', compact('stats', 'chart', 'topProducts', 'lowStock', 'paymentMix', 'recent', 'branchCompare', 'pharmacy', 'finance'));
    }
}

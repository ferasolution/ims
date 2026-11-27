<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class ReportController extends Controller
{
    public const TYPES = [
        'sales' => 'Sales Summary',
        'profit' => 'Profit & Loss',
        'products' => 'Best Sellers',
        'stock' => 'Stock Valuation',
        'low-stock' => 'Low Stock',
        'purchases' => 'Purchases',
        'staff' => 'Sales by Staff',
    ];

    public function index(Request $request, string $type = 'sales')
    {
        abort_unless(isset(self::TYPES[$type]), 404);
        [$from, $to, $branchId] = $this->range($request);

        return Inertia::render('Reports/Index', [
            'type' => $type,
            'types' => self::TYPES,
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'branch' => $request->query('branch', (string) $this->branchId()),
            ],
            'branches' => Branch::orderBy('name')->get(['id', 'name']),
            'canAllBranches' => $request->user()->canAccessAllBranches(),
            'report' => $this->build($type, $from, $to, $branchId),
        ]);
    }

    public function export(Request $request, string $type)
    {
        abort_unless(isset(self::TYPES[$type]), 404);
        [$from, $to, $branchId] = $this->range($request);
        $report = $this->build($type, $from, $to, $branchId);

        return response()->streamDownload(function () use ($report) {
            $out = fopen('php://output', 'w');
            fputcsv($out, array_column($report['columns'], 'label'));
            foreach ($report['rows'] as $row) {
                fputcsv($out, array_map(fn ($c) => $row[$c['key']] ?? '', $report['columns']));
            }
            fclose($out);
        }, "{$type}-report-{$from->toDateString()}-to-{$to->toDateString()}.csv", ['Content-Type' => 'text/csv']);
    }

    protected function range(Request $request): array
    {
        $from = Carbon::parse($request->query('from', now()->startOfMonth()->toDateString()))->startOfDay();
        $to = Carbon::parse($request->query('to', now()->toDateString()))->endOfDay();
        $branchId = $this->branchFilter($request->query('branch'));

        return [$from, $to, $branchId];
    }

    protected function build(string $type, Carbon $from, Carbon $to, ?int $branchId): array
    {
        $tid = $this->tenant()->id;
        $sales = fn () => Sale::whereBetween('sales.sale_date', [$from, $to])->when($branchId, fn ($q) => $q->where('sales.branch_id', $branchId));

        switch ($type) {
            case 'sales':
                $rows = $sales()->selectRaw('DATE(sale_date) as day, COUNT(*) as orders, SUM(subtotal) as subtotal, SUM(discount) as discount,
                        SUM(tax_total) as tax, SUM(grand_total) as total, SUM(paid_amount) as paid')
                    ->groupBy('day')->orderBy('day')->get()
                    ->map(fn ($r) => ['day' => (string) $r->day, 'orders' => (int) $r->orders, 'subtotal' => (float) $r->subtotal, 'discount' => (float) $r->discount,
                        'tax' => (float) $r->tax, 'total' => (float) $r->total, 'due' => round($r->total - $r->paid, 2)])->all();

                return [
                    'columns' => [['key' => 'day', 'label' => 'Date'], ['key' => 'orders', 'label' => 'Orders', 'type' => 'int'], ['key' => 'subtotal', 'label' => 'Subtotal', 'type' => 'money'],
                        ['key' => 'discount', 'label' => 'Discount', 'type' => 'money'], ['key' => 'tax', 'label' => 'Tax', 'type' => 'money'], ['key' => 'total', 'label' => 'Total', 'type' => 'money'], ['key' => 'due', 'label' => 'Due', 'type' => 'money']],
                    'rows' => $rows,
                    'chart' => ['x' => 'day', 'y' => 'total'],
                    'summary' => [
                        ['label' => 'Orders', 'value' => array_sum(array_column($rows, 'orders')), 'type' => 'int'],
                        ['label' => 'Gross sales', 'value' => array_sum(array_column($rows, 'total')), 'type' => 'money'],
                        ['label' => 'Tax collected', 'value' => array_sum(array_column($rows, 'tax')), 'type' => 'money'],
                        ['label' => 'Outstanding', 'value' => array_sum(array_column($rows, 'due')), 'type' => 'money'],
                    ],
                ];

            case 'profit':
                $s = $sales()->selectRaw('COALESCE(SUM(subtotal),0) as subtotal, COALESCE(SUM(discount),0) as discount, COALESCE(SUM(cost_total),0) as cost, COALESCE(SUM(tax_total),0) as tax')->first();
                $returns = (float) SaleReturn::whereBetween('return_date', [$from->toDateString(), $to->toDateString()])->when($branchId, fn ($q) => $q->where('branch_id', $branchId))->sum('total');
                $returnedCost = (float) DB::table('sale_return_items')
                    ->join('sale_returns', 'sale_returns.id', '=', 'sale_return_items.sale_return_id')
                    ->join('sale_items', 'sale_items.id', '=', 'sale_return_items.sale_item_id')
                    ->where('sale_returns.tenant_id', $tid)
                    ->whereBetween('sale_returns.return_date', [$from->toDateString(), $to->toDateString()])
                    ->when($branchId, fn ($q) => $q->where('sale_returns.branch_id', $branchId))
                    ->sum(DB::raw('sale_return_items.quantity * sale_items.cost_price'));
                $purchases = (float) Purchase::whereBetween('purchase_date', [$from->toDateString(), $to->toDateString()])->when($branchId, fn ($q) => $q->where('branch_id', $branchId))->sum('grand_total');

                $revenue = $s->subtotal - $s->discount;
                $cogs = $s->cost - $returnedCost;
                $gross = $revenue - $returns - $cogs;
                $rows = [
                    ['line' => 'Gross sales (before tax)', 'amount' => round($s->subtotal, 2)],
                    ['line' => 'Less: discounts', 'amount' => -round($s->discount, 2)],
                    ['line' => 'Less: returns & refunds', 'amount' => -round($returns, 2)],
                    ['line' => 'Net revenue', 'amount' => round($revenue - $returns, 2)],
                    ['line' => 'Less: cost of goods sold', 'amount' => -round($cogs, 2)],
                    ['line' => 'Gross profit', 'amount' => round($gross, 2)],
                    ['line' => 'Sales tax collected (liability)', 'amount' => round($s->tax, 2)],
                    ['line' => 'Purchases in period (for reference)', 'amount' => round($purchases, 2)],
                ];

                return [
                    'columns' => [['key' => 'line', 'label' => 'Line'], ['key' => 'amount', 'label' => 'Amount', 'type' => 'money']],
                    'rows' => $rows,
                    'summary' => [
                        ['label' => 'Net revenue', 'value' => $revenue - $returns, 'type' => 'money'],
                        ['label' => 'COGS', 'value' => $cogs, 'type' => 'money'],
                        ['label' => 'Gross profit', 'value' => $gross, 'type' => 'money'],
                        ['label' => 'Margin', 'value' => ($revenue - $returns) > 0 ? round($gross / ($revenue - $returns) * 100, 1) : 0, 'type' => 'percent'],
                    ],
                ];

            case 'products':
                $rows = DB::table('sale_items')->join('sales', 'sales.id', '=', 'sale_items.sale_id')
                    ->join('products', 'products.id', '=', 'sale_items.product_id')
                    ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
                    ->where('sales.tenant_id', $tid)
                    ->whereBetween('sales.sale_date', [$from, $to])
                    ->when($branchId, fn ($q) => $q->where('sales.branch_id', $branchId))
                    ->groupBy('products.id', 'products.name', 'products.sku', 'categories.name')
                    ->selectRaw('products.name, products.sku, categories.name as category, SUM(sale_items.quantity) as qty,
                        SUM(sale_items.subtotal) as revenue, SUM(sale_items.subtotal - sale_items.quantity * sale_items.cost_price) as profit')
                    ->orderByDesc('revenue')->limit(100)->get()
                    ->map(fn ($r) => ['name' => $r->name, 'sku' => $r->sku, 'category' => $r->category, 'qty' => (float) $r->qty, 'revenue' => (float) $r->revenue, 'profit' => (float) $r->profit])->all();

                return [
                    'columns' => [['key' => 'name', 'label' => 'Product'], ['key' => 'sku', 'label' => 'SKU'], ['key' => 'category', 'label' => 'Category'],
                        ['key' => 'qty', 'label' => 'Qty sold', 'type' => 'qty'], ['key' => 'revenue', 'label' => 'Revenue', 'type' => 'money'], ['key' => 'profit', 'label' => 'Profit', 'type' => 'money']],
                    'rows' => $rows,
                    'chart' => ['x' => 'name', 'y' => 'revenue', 'kind' => 'bar', 'limit' => 10],
                    'summary' => [
                        ['label' => 'Products sold', 'value' => count($rows), 'type' => 'int'],
                        ['label' => 'Units sold', 'value' => array_sum(array_column($rows, 'qty')), 'type' => 'qty'],
                        ['label' => 'Revenue', 'value' => array_sum(array_column($rows, 'revenue')), 'type' => 'money'],
                        ['label' => 'Profit', 'value' => array_sum(array_column($rows, 'profit')), 'type' => 'money'],
                    ],
                ];

            case 'stock':
            case 'low-stock':
                $q = DB::table('products')
                    ->leftJoin('stocks', function ($j) use ($branchId) {
                        $j->on('stocks.product_id', '=', 'products.id');
                        if ($branchId) {
                            $j->where('stocks.branch_id', '=', $branchId);
                        }
                    })
                    ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
                    ->where('products.tenant_id', $tid)->where('products.is_active', true)
                    ->groupBy('products.id', 'products.name', 'products.sku', 'categories.name', 'products.cost_price', 'products.price', 'products.alert_quantity')
                    ->selectRaw('products.name, products.sku, categories.name as category, products.cost_price, products.price, products.alert_quantity,
                        COALESCE(SUM(stocks.quantity),0) as qty');
                if ($type === 'low-stock') {
                    $q->havingRaw('COALESCE(SUM(stocks.quantity),0) <= products.alert_quantity')->orderBy('qty');
                } else {
                    $q->orderBy('products.name');
                }
                $rows = $q->get()->map(fn ($r) => [
                    'name' => $r->name, 'sku' => $r->sku, 'category' => $r->category, 'qty' => (float) $r->qty,
                    'alert' => (float) $r->alert_quantity, 'cost' => (float) $r->cost_price, 'price' => (float) $r->price,
                    'cost_value' => round($r->qty * $r->cost_price, 2), 'retail_value' => round($r->qty * $r->price, 2),
                    'reorder' => max(0, round($r->alert_quantity * 3 - $r->qty, 2)),
                ])->all();

                $cols = [['key' => 'name', 'label' => 'Product'], ['key' => 'sku', 'label' => 'SKU'], ['key' => 'category', 'label' => 'Category'], ['key' => 'qty', 'label' => 'In stock', 'type' => 'qty']];
                $cols = $type === 'stock'
                    ? array_merge($cols, [['key' => 'cost', 'label' => 'Unit cost', 'type' => 'money'], ['key' => 'cost_value', 'label' => 'Cost value', 'type' => 'money'], ['key' => 'retail_value', 'label' => 'Retail value', 'type' => 'money']])
                    : array_merge($cols, [['key' => 'alert', 'label' => 'Alert at', 'type' => 'qty'], ['key' => 'reorder', 'label' => 'Suggested reorder', 'type' => 'qty']]);

                return [
                    'columns' => $cols,
                    'rows' => $rows,
                    'dateless' => true,
                    'summary' => $type === 'stock' ? [
                        ['label' => 'Products', 'value' => count($rows), 'type' => 'int'],
                        ['label' => 'Units on hand', 'value' => array_sum(array_column($rows, 'qty')), 'type' => 'qty'],
                        ['label' => 'Cost value', 'value' => array_sum(array_column($rows, 'cost_value')), 'type' => 'money'],
                        ['label' => 'Retail value', 'value' => array_sum(array_column($rows, 'retail_value')), 'type' => 'money'],
                    ] : [
                        ['label' => 'Items at or below alert level', 'value' => count($rows), 'type' => 'int'],
                        ['label' => 'Out of stock', 'value' => count(array_filter($rows, fn ($r) => $r['qty'] <= 0)), 'type' => 'int'],
                    ],
                ];

            case 'purchases':
                $rows = Purchase::with('supplier:id,name')
                    ->whereBetween('purchase_date', [$from->toDateString(), $to->toDateString()])
                    ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
                    ->orderBy('purchase_date')->get()
                    ->map(fn ($p) => ['date' => $p->purchase_date->toDateString(), 'reference' => $p->reference, 'supplier' => $p->supplier?->name,
                        'status' => ucfirst($p->status), 'total' => $p->grand_total, 'paid' => $p->paid_amount, 'due' => round($p->grand_total - $p->paid_amount, 2)])->all();

                return [
                    'columns' => [['key' => 'date', 'label' => 'Date'], ['key' => 'reference', 'label' => 'Reference'], ['key' => 'supplier', 'label' => 'Supplier'], ['key' => 'status', 'label' => 'Status'],
                        ['key' => 'total', 'label' => 'Total', 'type' => 'money'], ['key' => 'paid', 'label' => 'Paid', 'type' => 'money'], ['key' => 'due', 'label' => 'Due', 'type' => 'money']],
                    'rows' => $rows,
                    'summary' => [
                        ['label' => 'Purchase orders', 'value' => count($rows), 'type' => 'int'],
                        ['label' => 'Total purchased', 'value' => array_sum(array_column($rows, 'total')), 'type' => 'money'],
                        ['label' => 'Paid', 'value' => array_sum(array_column($rows, 'paid')), 'type' => 'money'],
                        ['label' => 'Payable', 'value' => array_sum(array_column($rows, 'due')), 'type' => 'money'],
                    ],
                ];

            case 'staff':
                $rows = $sales()->join('users', 'users.id', '=', 'sales.user_id')
                    ->groupBy('users.id', 'users.name')
                    ->selectRaw('users.name, COUNT(*) as orders, SUM(sales.grand_total) as total, AVG(sales.grand_total) as avg_order')
                    ->orderByDesc('total')->get()
                    ->map(fn ($r) => ['name' => $r->name, 'orders' => (int) $r->orders, 'total' => (float) $r->total, 'avg' => round((float) $r->avg_order, 2)])->all();

                return [
                    'columns' => [['key' => 'name', 'label' => 'Staff member'], ['key' => 'orders', 'label' => 'Orders', 'type' => 'int'],
                        ['key' => 'total', 'label' => 'Sales', 'type' => 'money'], ['key' => 'avg', 'label' => 'Avg. order', 'type' => 'money']],
                    'rows' => $rows,
                    'chart' => ['x' => 'name', 'y' => 'total', 'kind' => 'bar'],
                    'summary' => [
                        ['label' => 'Staff with sales', 'value' => count($rows), 'type' => 'int'],
                        ['label' => 'Total sales', 'value' => array_sum(array_column($rows, 'total')), 'type' => 'money'],
                    ],
                ];
        }

        return ['columns' => [], 'rows' => []];
    }
}

<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\JwInvoice;
use App\Models\JwItem;
use App\Models\LedgerEntry;
use App\Models\OldGold;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends JewelleryController
{
    public function index()
    {
        $today = now()->startOfDay();
        $tid = $this->tenant()->id;

        $todayInv = JwInvoice::where('invoice_date', '>=', $today);
        $stock = JwItem::whereIn('status', ['available', 'reserved', 'repair'])
            ->selectRaw('COUNT(*) as pieces, COALESCE(SUM(gross_weight),0) as gross, COALESCE(SUM(net_metal_weight),0) as net,
                COALESCE(SUM(gold_alloy_weight + solder_weight),0) as gold, COALESCE(SUM(fine_gold_weight),0) as fine, COALESCE(SUM(silver_weight),0) as silver')->first();

        $cashToday = Payment::where('tenant_id', $tid)->where('paid_on', now()->toDateString())->where('amount', '>', 0)->sum('amount');

        $outstanding = LedgerEntry::where('party_type', 'customer')->groupBy('party_id')
            ->selectRaw('party_id, SUM(debit) - SUM(credit) as bal')->get()->where('bal', '>', 0)->sum('bal');

        $from = now()->subDays(13)->startOfDay();
        $daily = JwInvoice::where('invoice_date', '>=', $from)->selectRaw('DATE(invoice_date) as d, SUM(grand_total) as total, COUNT(*) as n')
            ->groupBy('d')->get()->keyBy(fn ($r) => (string) $r->d);
        $chart = [];
        for ($d = $from->copy(); $d->lte(now()); $d->addDay()) {
            $r = $daily->get($d->toDateString());
            $chart[] = ['date' => $d->format('d M'), 'sales' => (float) ($r->total ?? 0), 'invoices' => (int) ($r->n ?? 0)];
        }

        $recentInv = JwInvoice::with('customer:id,name')->latest('invoice_date')->limit(6)->get(['id', 'invoice_no', 'customer_id', 'invoice_date', 'grand_total', 'payment_status'])
            ->map(fn ($i) => ['kind' => 'sale', 'id' => $i->id, 'ref' => $i->invoice_no, 'who' => $i->customer?->name ?? 'Walk-in', 'at' => $i->invoice_date, 'amount' => $i->grand_total, 'status' => $i->payment_status]);
        $recentOg = OldGold::with('customer:id,name')->latest('received_at')->limit(4)->get(['id', 'reference', 'customer_id', 'received_at', 'final_amount', 'type'])
            ->map(fn ($o) => ['kind' => 'old_gold', 'id' => $o->id, 'ref' => $o->reference, 'who' => $o->customer?->name ?? 'Walk-in', 'at' => $o->received_at, 'amount' => $o->final_amount, 'status' => $o->type]);

        $byKarat = JwItem::whereIn('status', ['available', 'reserved'])->groupBy('karat')
            ->selectRaw('karat, COUNT(*) as pieces, SUM(net_metal_weight) as net, SUM(fine_gold_weight) as fine')->orderByDesc('fine')->get();

        return Inertia::render('Jewellery/Dashboard', [
            'stats' => [
                'today_sales' => (float) (clone $todayInv)->sum('grand_total'),
                'today_invoices' => (clone $todayInv)->count(),
                'today_purchases' => (float) OldGold::where('received_at', '>=', $today)->where('type', 'purchase')->sum('final_amount'),
                'today_old_gold_g' => (float) OldGold::where('received_at', '>=', $today)->sum('fine_gold_weight'),
                'today_cash' => (float) $cashToday,
                'today_outstanding' => (float) (clone $todayInv)->sum('balance'),
                'outstanding' => (float) $outstanding,
                'available' => JwItem::where('status', 'available')->count(),
                'reserved' => JwItem::where('status', 'reserved')->count(),
                'repair' => JwItem::where('status', 'repair')->count(),
                'stock' => $stock,
            ],
            'chart' => $chart,
            'recent' => $recentInv->concat($recentOg)->sortByDesc('at')->values()->take(8),
            'byKarat' => $byKarat,
        ]);
    }
}

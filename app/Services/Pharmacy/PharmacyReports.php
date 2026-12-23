<?php

namespace App\Services\Pharmacy;

use App\Models\Branch;
use App\Models\ClinicVisit;
use App\Models\Doctor;
use App\Models\DoctorPayout;
use App\Models\Drawing;
use App\Models\Expense;
use App\Models\Partner;
use App\Models\ProductBatch;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Support\Tenancy;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Profit & loss for the shop, the clinic and both together, plus growth, aging and expiry. */
class PharmacyReports
{
    protected function settings(): array
    {
        return app(Tenancy::class)->tenant()->allSettings();
    }

    protected function branchIds(string $kind): array
    {
        return Branch::where('kind', $kind)->pluck('id')->all();
    }

    /** Recurring monthly expenses, pro-rated by the days of each month inside the range. */
    public function recurring(Carbon $from, Carbon $to, ?string $kind = null): array
    {
        $rows = [];
        foreach ($this->settings()['recurring_expenses'] ?? [] as $r) {
            $applies = $r['branch'] ?? 'shop';
            if ($kind && $applies !== $kind && $applies !== 'both') {
                continue;
            }
            $amount = 0.0;
            for ($m = $from->copy()->startOfMonth(); $m->lte($to); $m->addMonth()) {
                $start = $m->copy()->max($from);
                $end = $m->copy()->endOfMonth()->min($to);
                if ($end->lt($start)) {
                    continue;
                }
                $days = $start->copy()->startOfDay()->diffInDays($end->copy()->startOfDay()) + 1;
                $amount += (float) $r['amount'] * $days / $m->daysInMonth;
            }
            $share = $kind && $applies === 'both' ? 0.5 : 1;
            $rows[] = ['name' => $r['name'], 'amount' => round($amount * $share, 2)];
        }

        return $rows;
    }

    public function shop(Carbon $from, Carbon $to): array
    {
        $shopIds = $this->branchIds('shop');
        $sales = Sale::whereIn('branch_id', $shopIds)->whereBetween('sale_date', [$from, $to])
            ->selectRaw('COUNT(*) as n, COALESCE(SUM(subtotal),0) as subtotal, COALESCE(SUM(discount),0) as discount, COALESCE(SUM(cost_total),0) as cost, COALESCE(SUM(grand_total),0) as total, COALESCE(SUM(tax_total),0) as tax')->first();
        $returns = (float) SaleReturn::whereIn('branch_id', $shopIds)->whereBetween('return_date', [$from->toDateString(), $to->toDateString()])->sum('total');
        $returnedCost = (float) DB::table('sale_return_items')->join('sale_returns', 'sale_returns.id', '=', 'sale_return_items.sale_return_id')
            ->join('sale_items', 'sale_items.id', '=', 'sale_return_items.sale_item_id')
            ->where('sale_returns.tenant_id', app(Tenancy::class)->id())->whereIn('sale_returns.branch_id', $shopIds)
            ->whereBetween('sale_returns.return_date', [$from->toDateString(), $to->toDateString()])
            ->sum(DB::raw('sale_return_items.quantity * sale_items.cost_price'));
        $clinic = ClinicVisit::whereBetween('visit_date', [$from, $to])->selectRaw('COALESCE(SUM(shop_share),0) as shop_share, COALESCE(SUM(medicine_cost),0) as cost')->first();
        $expenses = (float) Expense::whereIn('branch_id', $shopIds)->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])->sum('amount');
        $recurring = $this->recurring($from, $to, 'shop');
        $recurringTotal = array_sum(array_column($recurring, 'amount'));

        $revenue = (float) $sales->subtotal - (float) $sales->discount;
        $cogs = (float) $sales->cost - $returnedCost;
        $gross = $revenue - $returns - $cogs;
        $clinicIncome = (float) $clinic->shop_share - (float) $clinic->cost; // shop's 40% less the cost of its medicine dispensed at the clinic
        $net = $gross + $clinicIncome - $expenses - $recurringTotal;

        return [
            'rows' => [
                ['line' => 'Shop sales (before tax)', 'amount' => round((float) $sales->subtotal, 2)],
                ['line' => 'Less: discounts', 'amount' => -round((float) $sales->discount, 2)],
                ['line' => 'Less: returns', 'amount' => -round($returns, 2)],
                ['line' => 'Less: cost of medicines sold', 'amount' => -round($cogs, 2)],
                ['line' => 'Gross profit (shop counter)', 'amount' => round($gross, 2), 'strong' => true],
                ['line' => 'Shop share from clinic', 'amount' => round((float) $clinic->shop_share, 2)],
                ['line' => 'Less: cost of medicine dispensed at clinic', 'amount' => -round((float) $clinic->cost, 2)],
                ['line' => 'Less: shop expenses', 'amount' => -round($expenses, 2)],
                ['line' => 'Less: fixed monthly expenses', 'amount' => -round($recurringTotal, 2)],
                ['line' => 'Net profit (shop)', 'amount' => round($net, 2), 'strong' => true],
            ],
            'summary' => ['invoices' => (int) $sales->n, 'revenue' => round($revenue, 2), 'gross' => round($gross, 2), 'net' => round($net, 2),
                'margin' => $revenue > 0 ? round($gross / $revenue * 100, 1) : 0],
            'recurring' => $recurring,
        ];
    }

    public function clinic(Carbon $from, Carbon $to): array
    {
        $v = ClinicVisit::completed()->whereBetween('visit_date', [$from, $to])->selectRaw("COUNT(*) as n,
            SUM(CASE WHEN type = 'consultation' THEN 1 ELSE 0 END) as consults, COALESCE(SUM(fee),0) as fees, COALESCE(SUM(medicine_total),0) as meds,
            COALESCE(SUM(discount),0) as discount, COALESCE(SUM(total),0) as total, COALESCE(SUM(doctor_share),0) as doctor,
            COALESCE(SUM(shop_share),0) as shop, COALESCE(SUM(clinic_share),0) as clinic, COALESCE(SUM(medicine_cost),0) as cost")->first();
        $clinicIds = $this->branchIds('clinic');
        $expenses = (float) Expense::whereIn('branch_id', $clinicIds)->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])->sum('amount');
        $recurring = $this->recurring($from, $to, 'clinic');
        $recurringTotal = array_sum(array_column($recurring, 'amount'));
        $net = (float) $v->clinic - $expenses - $recurringTotal;

        $byDoctor = ClinicVisit::completed()->with('doctor:id,name')->whereBetween('visit_date', [$from, $to])->whereNotNull('doctor_id')
            ->groupBy('doctor_id')->selectRaw('doctor_id, COUNT(*) as n, SUM(total) as total, SUM(doctor_share) as share')->get()
            ->map(fn ($r) => ['doctor' => $r->doctor?->name, 'visits' => (int) $r->n, 'total' => (float) $r->total, 'share' => (float) $r->share]);

        return [
            'rows' => [
                ['line' => 'Consultation fees', 'amount' => round((float) $v->fees, 2)],
                ['line' => 'Medicine dispensed (loose & packed)', 'amount' => round((float) $v->meds, 2)],
                ['line' => 'Less: discounts', 'amount' => -round((float) $v->discount, 2)],
                ['line' => 'Total collected at clinic', 'amount' => round((float) $v->total, 2), 'strong' => true],
                ['line' => 'Doctors\' share', 'amount' => -round((float) $v->doctor, 2)],
                ['line' => 'Shop\'s share', 'amount' => -round((float) $v->shop, 2)],
                ['line' => 'Clinic\'s share (counter sales)', 'amount' => round((float) $v->clinic, 2), 'strong' => true],
                ['line' => 'Less: clinic expenses', 'amount' => -round($expenses, 2)],
                ['line' => 'Less: fixed monthly expenses', 'amount' => -round($recurringTotal, 2)],
                ['line' => 'Net (clinic)', 'amount' => round($net, 2), 'strong' => true],
            ],
            'summary' => ['visits' => (int) $v->n, 'consults' => (int) $v->consults, 'total' => round((float) $v->total, 2), 'doctor' => round((float) $v->doctor, 2), 'net' => round($net, 2)],
            'byDoctor' => $byDoctor,
        ];
    }

    public function combined(Carbon $from, Carbon $to): array
    {
        $shop = $this->shop($from, $to);
        $clinic = $this->clinic($from, $to);
        $shopNet = $shop['summary']['net'];
        $clinicNet = $clinic['summary']['net'];
        $net = round($shopNet + $clinicNet, 2);

        $partners = Partner::where('is_active', true)->get()->map(function ($p) use ($net, $from, $to) {
            $drawn = (float) Drawing::where('partner_id', $p->id)->whereBetween('drawing_date', [$from->toDateString(), $to->toDateString()])->sum('amount');
            $share = round($net * $p->share_percent / 100, 2);

            return ['name' => $p->name, 'role' => $p->role, 'percent' => $p->share_percent, 'share' => $share, 'drawings' => round($drawn, 2), 'balance' => round($share - $drawn, 2)];
        });

        // Where the money came from (cash & bank receipts by source and account)
        $sources = DB::table('account_entries')->join('accounts', 'accounts.id', '=', 'account_entries.account_id')
            ->where('account_entries.tenant_id', app(Tenancy::class)->id())->whereBetween('account_entries.entry_date', [$from, $to])
            ->groupBy('account_entries.type', 'accounts.name')
            ->selectRaw('account_entries.type, accounts.name as account, SUM(amount_in) as money_in, SUM(amount_out) as money_out')->get()
            ->map(fn ($r) => ['type' => $r->type, 'account' => $r->account, 'in' => (float) $r->money_in, 'out' => (float) $r->money_out]);

        return [
            'rows' => [
                ['line' => 'Shop net profit', 'amount' => $shopNet],
                ['line' => 'Clinic net', 'amount' => $clinicNet],
                ['line' => 'Combined net profit', 'amount' => $net, 'strong' => true],
                ['line' => 'Less: owner / partner drawings', 'amount' => -round($partners->sum('drawings'), 2)],
                ['line' => 'Retained in business', 'amount' => round($net - $partners->sum('drawings'), 2), 'strong' => true],
            ],
            'shop' => $shop, 'clinic' => $clinic, 'partners' => $partners, 'sources' => $sources,
            'summary' => ['net' => $net, 'shop' => $shopNet, 'clinic' => $clinicNet, 'drawings' => round($partners->sum('drawings'), 2)],
        ];
    }

    /** Month by month since the first transaction. */
    public function growth(): array
    {
        $first = collect([Sale::min('sale_date'), ClinicVisit::min('visit_date'), Purchase::min('purchase_date')])->filter()->min();
        if (! $first) {
            return ['months' => []];
        }
        $months = [];
        $prev = null;
        for ($m = Carbon::parse($first)->startOfMonth(); $m->lte(now()); $m->addMonth()) {
            $from = $m->copy()->startOfMonth();
            $to = $m->copy()->endOfMonth()->min(now());
            $c = $this->combined($from, $to);
            $sales = $c['shop']['summary']['revenue'];
            $clinic = $c['clinic']['summary']['total'];
            $row = [
                'month' => $m->format('M Y'),
                'shop_sales' => $sales,
                'clinic' => $clinic,
                'gross' => $c['shop']['summary']['gross'],
                'net' => $c['summary']['net'],
                'purchases' => round((float) Purchase::whereBetween('purchase_date', [$from->toDateString(), $to->toDateString()])->sum('grand_total'), 2),
                'growth' => $prev && ($prev['shop_sales'] + $prev['clinic']) > 0 ? round((($sales + $clinic) - ($prev['shop_sales'] + $prev['clinic'])) / ($prev['shop_sales'] + $prev['clinic']) * 100, 1) : null,
            ];
            $months[] = $row;
            $prev = $row;
        }

        return ['months' => $months];
    }

    public function expiry(int $days, ?int $branchId = null): array
    {
        $limit = now()->addDays($days)->toDateString();
        $rows = ProductBatch::with(['product:id,name,potency,sku,cost_price', 'branch:id,name'])
            ->where('quantity', '>', 0)->whereNotNull('exp_date')->where('exp_date', '<=', $limit)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('exp_date')->get()
            ->map(fn ($b) => [
                'id' => $b->id, 'product' => trim($b->product?->name.' '.$b->product?->potency), 'sku' => $b->product?->sku, 'branch' => $b->branch?->name,
                'batch_no' => $b->batch_no, 'exp_date' => $b->exp_date?->toDateString(), 'qty' => $b->quantity,
                'days' => (int) now()->startOfDay()->diffInDays($b->exp_date, false), 'value' => round($b->quantity * ($b->cost ?: $b->product?->cost_price), 2),
                'product_id' => $b->product_id, 'branch_id' => $b->branch_id,
            ]);

        return ['rows' => $rows->values()->all(), 'expired' => $rows->where('days', '<', 0)->count(), 'soon' => $rows->where('days', '>=', 0)->count(), 'value' => round($rows->sum('value'), 2)];
    }

    /** FIFO: credits pay the oldest debits first; returns [balance, oldest unpaid date, open items]. */
    protected function fifo(array $debits, float $credits): array
    {
        usort($debits, fn ($a, $b) => strcmp((string) $a[0], (string) $b[0]));
        $left = $credits;
        $oldest = null;
        $open = 0;
        $balance = 0.0;
        foreach ($debits as [$date, $amt]) {
            $use = min($left, $amt);
            $left -= $use;
            $rest = round($amt - $use, 2);
            if ($rest > 0.009) {
                $oldest ??= $date;
                $open++;
                $balance += $rest;
            }
        }

        return [round($balance - $left, 2), $oldest, $open];
    }

    protected function agingRow(array $base, array $debits, float $credits): ?array
    {
        [$bal, $oldest, $open] = $this->fifo($debits, $credits);
        if ($bal <= 0.009 || ! $oldest) {
            return null;
        }
        $days = (int) Carbon::parse($oldest)->startOfDay()->diffInDays(now()->startOfDay());

        return $base + ['bills' => $open, 'balance' => $bal, 'oldest' => Carbon::parse($oldest)->toDateString(), 'days' => $days,
            'bucket' => $days <= 30 ? '0-30' : ($days <= 60 ? '31-60' : ($days <= 90 ? '61-90' : '90+'))];
    }

    public function customerAging(): array
    {
        $sales = Sale::whereNotNull('customer_id')->get(['id', 'customer_id', 'sale_date', 'grand_total'])->groupBy('customer_id');
        $salePay = \App\Models\Payment::where('payable_type', Sale::class)->selectRaw('payable_id, SUM(amount) as amt')->groupBy('payable_id')->pluck('amt', 'payable_id');
        $returns = \App\Models\SaleReturn::selectRaw('sale_id, SUM(total) as amt')->groupBy('sale_id')->pluck('amt', 'sale_id');
        $onAcc = \App\Models\Payment::where('payable_type', \App\Models\Customer::class)->selectRaw('payable_id, SUM(amount) as amt')->groupBy('payable_id')->pluck('amt', 'payable_id');
        $ids = $sales->keys()->merge($onAcc->keys())->merge(\App\Models\Customer::where('opening_balance', '!=', 0)->pluck('id'))->unique();

        $rows = \App\Models\Customer::whereIn('id', $ids)->get(['id', 'name', 'code', 'phone', 'opening_balance', 'created_at'])->map(function ($c) use ($sales, $salePay, $returns, $onAcc) {
            $ob = (float) $c->opening_balance;
            $debits = $ob > 0 ? [[$c->created_at->toDateTimeString(), $ob]] : [];
            $credits = ($ob < 0 ? -$ob : 0) + (float) ($onAcc[$c->id] ?? 0);
            foreach ($sales->get($c->id, collect()) as $s) {
                $debits[] = [Carbon::parse($s->sale_date)->toDateTimeString(), (float) $s->grand_total];
                $credits += (float) ($salePay[$s->id] ?? 0) + (float) ($returns[$s->id] ?? 0);
            }

            return $this->agingRow(['customer_id' => $c->id, 'name' => $c->name, 'code' => $c->code, 'phone' => $c->phone], $debits, $credits);
        })->filter()->sortByDesc('days')->values();

        return ['rows' => $rows->all(), 'total' => round($rows->sum('balance'), 2)];
    }

    public function supplierAging(): array
    {
        $purchases = Purchase::get(['id', 'supplier_id', 'purchase_date', 'grand_total'])->groupBy('supplier_id');
        $pay = \App\Models\Payment::where('payable_type', Purchase::class)->selectRaw('payable_id, SUM(amount) as amt')->groupBy('payable_id')->pluck('amt', 'payable_id');
        $onAcc = \App\Models\Payment::where('payable_type', \App\Models\Supplier::class)->selectRaw('payable_id, SUM(amount) as amt')->groupBy('payable_id')->pluck('amt', 'payable_id');
        $ids = $purchases->keys()->merge($onAcc->keys())->merge(\App\Models\Supplier::where('opening_balance', '!=', 0)->pluck('id'))->unique();

        $rows = \App\Models\Supplier::whereIn('id', $ids)->get(['id', 'name', 'company', 'phone', 'opening_balance', 'created_at'])->map(function ($s) use ($purchases, $pay, $onAcc) {
            $ob = (float) $s->opening_balance;
            $debits = $ob > 0 ? [[$s->created_at->toDateTimeString(), $ob]] : [];
            $credits = ($ob < 0 ? -$ob : 0) + (float) ($onAcc[$s->id] ?? 0);
            foreach ($purchases->get($s->id, collect()) as $p) {
                $debits[] = [Carbon::parse($p->purchase_date)->toDateTimeString(), (float) $p->grand_total];
                $credits += (float) ($pay[$p->id] ?? 0);
            }

            return $this->agingRow(['supplier_id' => $s->id, 'name' => $s->company ?: $s->name, 'phone' => $s->phone], $debits, $credits);
        })->filter()->sortByDesc('days')->values();

        return ['rows' => $rows->all(), 'total' => round($rows->sum('balance'), 2)];
    }

    public function doctorPayable(): array
    {
        return Doctor::orderBy('name')->get()->map(function ($d) {
            $earned = (float) ClinicVisit::where('doctor_id', $d->id)->sum('doctor_share');
            $paid = (float) DoctorPayout::where('doctor_id', $d->id)->sum('amount');
            $month = (float) ClinicVisit::where('doctor_id', $d->id)->where('visit_date', '>=', now()->startOfMonth())->sum('doctor_share');

            return ['id' => $d->id, 'name' => $d->name, 'qualification' => $d->qualification, 'phone' => $d->phone, 'fee' => $d->fee, 'share_percent' => $d->share_percent, 'user_id' => $d->user_id,
                'is_active' => $d->is_active, 'earned' => round($earned, 2), 'paid' => round($paid, 2), 'payable' => round($earned - $paid, 2), 'this_month' => round($month, 2),
                'visits' => ClinicVisit::completed()->where('doctor_id', $d->id)->count()];
        })->all();
    }
}

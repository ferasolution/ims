<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\Category;
use App\Models\Customer;
use App\Models\JwItem;
use App\Models\LedgerEntry;
use App\Models\MetalRate;
use App\Services\Jewellery\ItemPricer;
use App\Services\Jewellery\JewellerySaleService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PosController extends JewelleryController
{
    public function index(ItemPricer $pricer)
    {
        $sheet = $this->ctx()->sheet();

        return Inertia::render('Jewellery/Pos', [
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'customers' => Customer::orderBy('name')->limit(1000)->get(['id', 'name', 'phone']),
            'items' => $this->items($pricer, $sheet, null, null),
            'rateHistory' => MetalRate::orderByDesc('effective_at')->limit(10)->get(['id', 'effective_at', 'gold24_sell_tola', 'gold24_buy_tola']),
            'pricingMethod' => $this->ctx()->pricingMethod(),
            'canPrice' => $this->can('pricing.edit'),
            'canRate' => $this->can('rates.edit'),
            'canOldGold' => $this->can('oldgold.create'),
            'units' => $this->ctx()->units()->factors(),
        ]);
    }

    public function lookup(Request $request, ItemPricer $pricer)
    {
        $sheet = $this->ctx()->sheet();
        $q = trim((string) $request->query('q'));
        if ($request->boolean('exact') && $q !== '') {
            $item = JwItem::with('category:id,name')->whereIn('status', ['available', 'reserved'])
                ->where(fn ($w) => $w->where('item_code', $q)->orWhere('barcode', $q))->first();

            return response()->json(['item' => $item ? $pricer->card($item, $sheet) : null]);
        }

        return response()->json(['items' => $this->items($pricer, $sheet, $q, $request->query('category'))]);
    }

    public function customer(int $id)
    {
        $c = Customer::findOrFail($id);
        $bal = LedgerEntry::balance('customer', $c->id);

        return response()->json(['id' => $c->id, 'balance' => $bal]);
    }

    public function quote(Request $request, JewellerySaleService $sales)
    {
        $q = $sales->quote($this->payload($request), $this->can('pricing.edit'), $this->can('rates.edit'));

        return response()->json($this->present($q));
    }

    public function store(Request $request, JewellerySaleService $sales)
    {
        $data = $this->payload($request) + ['branch_id' => $this->branchId()];
        $invoice = $sales->create($data, $this->can('pricing.edit'), $this->can('rates.edit'));

        return response()->json(['invoice_id' => $invoice->id, 'invoice_no' => $invoice->invoice_no, 'url' => route('jw.invoices.show', $invoice)]);
    }

    protected function payload(Request $request): array
    {
        return $request->validate([
            'customer_id' => ['nullable', 'integer'],
            'rate_id' => ['nullable', 'integer'],
            'manual_rate_sell' => ['nullable', 'numeric', 'min:1'],
            'manual_rate_buy' => ['nullable', 'numeric', 'min:1'],
            'pricing_method' => ['nullable', 'in:fine,karat,metals'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.id' => ['required', 'integer'],
            'items.*.overrides' => ['nullable', 'array'],
            'items.*.overrides.making_type' => ['nullable', 'in:fixed,percent,per_gram,per_piece'],
            'items.*.overrides.making_value' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.wastage_type' => ['nullable', 'in:percent,weight'],
            'items.*.overrides.wastage_value' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.stone_charges' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.other_charges' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.discount' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.final_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.overrides.reason' => ['nullable', 'string', 'max:191'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'old_gold' => ['nullable', 'array'],
            'old_gold.*.description' => ['nullable', 'string', 'max:191'],
            'old_gold.*.gross_weight' => ['required'],
            'old_gold.*.stone_deduction' => ['nullable'],
            'old_gold.*.karat' => ['nullable', 'string', 'max:10'],
            'old_gold.*.tested_purity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'old_gold.*.deduction_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'old_gold.*.buy_rate_per_gram' => ['nullable', 'numeric', 'min:0'],
            'use_credit' => ['nullable', 'numeric', 'min:0'],
            'payments' => ['nullable', 'array'],
            'payments.*.method' => ['required', 'in:cash,card,bank,cheque,mobile'],
            'payments.*.amount' => ['nullable', 'numeric', 'min:0'],
            'refund_settlement' => ['nullable', 'in:cash,credit'],
            'request_id' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);
    }

    protected function present(array $q): array
    {
        $s = fn ($v) => (string) $v;

        return [
            'method' => $q['method'],
            'rate' => $q['sheet'],
            'lines' => collect($q['lines'])->map(fn ($l) => ['id' => $l['item']->id, 'item_code' => $l['item']->item_code] + $l['price'])->all(),
            'items_total' => $s($q['items_total']),
            'discount' => $s($q['discount']),
            'grand_total' => $s($q['grand_total']),
            'old_gold' => $q['old_gold'],
            'old_gold_total' => $s($q['old_gold_total']),
            'credit_available' => $s($q['credit_available']),
            'credit_used' => $s($q['credit_used']),
            'payable' => $s($q['payable']),
            'paid_in' => $s($q['paid_in']),
            'change' => $s($q['change']),
            'balance' => $s($q['balance']),
            'refund_due' => $s($q['refund_due']),
        ];
    }

    protected function items(ItemPricer $pricer, array $sheet, ?string $q, $category): array
    {
        return JwItem::with('category:id,name')
            ->whereIn('status', ['available', 'reserved'])
            ->search($q)
            ->when($category, fn ($w, $v) => $w->where('category_id', $v))
            ->orderByDesc('id')->limit(80)->get()
            ->map(fn ($i) => $pricer->card($i, $sheet))->all();
    }
}

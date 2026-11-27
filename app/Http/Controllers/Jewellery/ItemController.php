<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\AuditLog;
use App\Models\Category;
use App\Models\JwItem;
use App\Models\Supplier;
use App\Services\DocumentNumber;
use App\Services\Jewellery\ItemPricer;
use App\Support\Jewellery\GoldCalc;
use App\Support\Jewellery\Units;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ItemController extends JewelleryController
{
    public const WEIGHT_FIELDS = ['gross_weight', 'stone_weight', 'nonmetal_weight', 'gold_alloy_weight', 'silver_weight', 'copper_weight', 'other_metal_weight', 'solder_weight'];

    public function index(Request $request, ItemPricer $pricer)
    {
        $filters = $request->only(['search', 'status', 'category', 'karat']);
        $base = JwItem::query()
            ->search($filters['search'] ?? null)
            ->when($filters['category'] ?? null, fn ($q, $v) => $q->where('category_id', $v))
            ->when($filters['karat'] ?? null, fn ($q, $v) => $q->where('karat', $v));
        $status = $filters['status'] ?? 'in_stock';
        $listed = (clone $base)->when($status === 'in_stock', fn ($q) => $q->whereIn('status', ['available', 'reserved', 'repair']))
            ->when($status && $status !== 'in_stock' && $status !== 'all', fn ($q) => $q->where('status', $status));

        $summary = (clone $listed)->selectRaw('COUNT(*) as pieces, COALESCE(SUM(gross_weight),0) as gross, COALESCE(SUM(net_metal_weight),0) as net,
            COALESCE(SUM(fine_gold_weight),0) as fine, COALESCE(SUM(silver_weight),0) as silver, COALESCE(SUM(purchase_cost),0) as cost')->first();

        $sheet = $this->ctx()->sheet();
        $items = (clone $listed)->with('category:id,name')->orderByDesc('id')->paginate(24)->withQueryString();
        $items->getCollection()->transform(function (JwItem $i) use ($pricer, $sheet) {
            $card = $pricer->card($i, $sheet);
            $card['entry_date'] = $i->entry_date?->toDateString();
            $card['purchase_cost'] = $this->can('costs.view') ? $i->purchase_cost : null;

            return $card;
        });

        $byStatus = JwItem::groupBy('status')->selectRaw('status, COUNT(*) as c')->pluck('c', 'status');

        return Inertia::render('Jewellery/Items/Index', [
            'items' => $items,
            'summary' => $summary->only(['pieces', 'gross', 'net', 'fine', 'silver']) + ['cost' => $this->can('costs.view') ? $summary->cost : null],
            'byStatus' => $byStatus,
            'filters' => $filters + ['status' => $status],
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'karats' => array_keys(GoldCalc::KARATS),
        ]);
    }

    public function create()
    {
        return Inertia::render('Jewellery/Items/Form', $this->formData() + ['item' => null]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $item = DB::transaction(function () use ($data, $request) {
            $data['item_code'] = DocumentNumber::next(JwItem::class, 'item_code', $this->ctx()->settings()['item_prefix'] ?? 'JW');
            $data['barcode'] = ($data['barcode'] ?? null) ?: $data['item_code'];
            $data['photos'] = $this->storePhotos($request);
            $data['created_by'] = auth()->id();
            $data['branch_id'] = $this->branchId();
            $item = JwItem::create($data);
            AuditLog::record('item.created', $item, "Added {$item->item_code} {$item->name}", ['gross' => $item->gross_weight, 'karat' => $item->karat]);

            return $item;
        });

        return redirect()->route('jw.items.show', $item)->with('success', "Piece {$item->item_code} added to stock.");
    }

    public function show(JwItem $item, ItemPricer $pricer)
    {
        $item->load(['category:id,name', 'supplier:id,name,company', 'creator:id,name']);
        $sheet = $this->ctx()->sheet();
        $data = $item->toArray();
        if (! $this->can('costs.view')) {
            unset($data['purchase_cost']);
        }

        return Inertia::render('Jewellery/Items/Show', [
            'item' => $data,
            'composition' => GoldCalc::composition($item->calcInput()),
            'pricing' => [
                'fine' => $pricer->price($item, $sheet, 'fine'),
                'karat' => $pricer->price($item, $sheet, 'karat'),
                'metals' => $pricer->price($item, $sheet, 'metals'),
            ],
            'defaultMethod' => $this->ctx()->pricingMethod(),
            'audit' => AuditLog::with('user:id,name')->where('subject_type', JwItem::class)->where('subject_id', $item->id)->latest('id')->limit(20)->get(),
            'statuses' => JwItem::STATUSES,
            'units' => $this->ctx()->units()->factors(),
        ]);
    }

    public function edit(JwItem $item)
    {
        abort_if($item->status === 'sold', 403, 'Sold pieces cannot be edited. Use a return instead.');

        return Inertia::render('Jewellery/Items/Form', $this->formData() + ['item' => $item]);
    }

    public function update(Request $request, JwItem $item)
    {
        abort_if($item->status === 'sold', 403, 'Sold pieces cannot be edited.');
        $data = $this->validated($request, $item);
        $before = $item->only(['gross_weight', 'net_metal_weight', 'fine_gold_weight', 'gold_purity', 'verified_purity', 'karat', 'making_value', 'purchase_cost']);

        $photos = array_values(array_diff($item->photos ?? [], (array) $request->input('remove_photos', [])));
        foreach (array_diff($item->photos ?? [], $photos) as $gone) {
            Storage::disk('public')->delete($gone);
        }
        $data['photos'] = array_merge($photos, $this->storePhotos($request));
        if (empty($data['barcode'])) {
            $data['barcode'] = $item->item_code;
        }

        $item->update($data);
        $after = $item->only(array_keys($before));
        $changed = array_filter($after, fn ($v, $k) => (string) $v !== (string) $before[$k], ARRAY_FILTER_USE_BOTH);
        AuditLog::record('item.updated', $item, "Edited {$item->item_code}", ['before' => array_intersect_key($before, $changed), 'after' => $changed]);

        return redirect()->route('jw.items.show', $item)->with('success', 'Piece updated.');
    }

    public function status(Request $request, JwItem $item)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['available', 'reserved', 'repair', 'returned'])],
            'reason' => ['required', 'string', 'max:191'],
        ]);
        abort_if($item->status === 'sold', 422, 'Sold pieces change status through returns only.');
        $old = $item->status;
        $item->update(['status' => $data['status']]);
        AuditLog::record('item.status', $item, "Status {$old} to {$data['status']}: {$data['reason']}", ['from' => $old, 'to' => $data['status'], 'reason' => $data['reason']]);

        return back()->with('success', 'Status updated.');
    }

    /** Live, server-side calculation for the item form. */
    public function calc(Request $request)
    {
        $units = $this->ctx()->units();
        $in = $request->all();
        $calc = [];
        foreach (self::WEIGHT_FIELDS as $f) {
            if ($f === 'gold_alloy_weight' && $this->blankWeight($in[$f] ?? null)) {
                continue;
            }
            $calc[$f] = (string) $units->parse($in[$f] ?? 0);
        }
        foreach (['gold_purity', 'verified_purity', 'solder_purity', 'karat', 'making_type', 'making_value', 'wastage_type', 'wastage_value', 'stone_charges', 'other_charges'] as $f) {
            $calc[$f] = $in[$f] ?? null;
        }
        if (empty($calc['gold_purity']) && ! empty($calc['karat'])) {
            $calc['gold_purity'] = GoldCalc::purityForKarat($calc['karat']);
        }
        $comp = GoldCalc::composition($calc);
        $sheet = $this->ctx()->sheet();
        $price = $comp['errors'] ? null : GoldCalc::price($calc, $sheet, $this->ctx()->pricingMethod(), [], $this->ctx()->moneyScale(), $this->ctx()->taxRate());

        return response()->json(['composition' => $comp, 'price' => $price, 'rate_set' => (bool) $sheet['id']]);
    }

    public function labels(Request $request)
    {
        $ids = array_filter(explode(',', (string) $request->query('ids')));
        $items = JwItem::query()->when($ids, fn ($q) => $q->whereIn('id', $ids), fn ($q) => $q->where('status', 'available')->limit(60))
            ->orderBy('item_code')->get(['id', 'item_code', 'barcode', 'name', 'karat', 'gross_weight', 'net_metal_weight']);

        return Inertia::render('Jewellery/Items/Labels', ['items' => $items]);
    }

    protected function formData(): array
    {
        return [
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'company']),
            'karats' => GoldCalc::KARATS,
            'units' => $this->ctx()->units()->factors(),
            'defaults' => array_intersect_key($this->ctx()->settings(), array_flip(['default_making_type', 'default_making_value', 'default_wastage_type', 'default_wastage_value', 'default_weight_unit', 'weight_decimals'])),
            'canCost' => $this->can('costs.view'),
        ];
    }

    protected function blankWeight($v): bool
    {
        if (is_array($v)) {
            if (array_key_exists('value', $v)) {
                return $v['value'] === null || $v['value'] === '';
            }

            return collect($v)->filter(fn ($x) => $x !== null && $x !== '')->isEmpty();
        }

        return $v === null || $v === '';
    }

    protected function validated(Request $request, ?JwItem $item = null): array
    {
        $tid = $this->tenant()->id;
        $raw = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'category_id' => ['nullable', Rule::exists('categories', 'id')->where('tenant_id', $tid)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tid)],
            'barcode' => ['nullable', 'string', 'max:64'],
            'design_no' => ['nullable', 'string', 'max:64'],
            'entry_date' => ['required', 'date'],
            'karat' => ['nullable', 'string', 'max:10'],
            'gold_purity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'verified_purity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'solder_purity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'other_metal_desc' => ['nullable', 'string', 'max:191'],
            'making_type' => ['required', 'in:fixed,percent,per_gram,per_piece'],
            'making_value' => ['required', 'numeric', 'min:0'],
            'wastage_type' => ['required', 'in:percent,weight'],
            'wastage_value' => ['required', 'numeric', 'min:0'],
            'stone_charges' => ['nullable', 'numeric', 'min:0'],
            'other_charges' => ['nullable', 'numeric', 'min:0'],
            'purchase_cost' => ['nullable', 'numeric', 'min:0'],
            'purchase_ref' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'photos' => ['nullable', 'array', 'max:6'],
            'photos.*' => ['image', 'max:4096'],
            'weights' => ['required', 'array'],
            'weights.*.value' => ['nullable', 'numeric', 'min:0'],
            'weights.*.unit' => ['nullable', 'in:g,mg,tola,masha,ratti,point'],
        ]);

        $units = $this->ctx()->units();
        $data = collect($raw)->except(['photos', 'weights', 'purchase_cost'])->all();
        $entered = [];
        foreach (self::WEIGHT_FIELDS as $f) {
            $w = $raw['weights'][$f] ?? null;
            $entered[$f] = $w;
            if ($f === 'gold_alloy_weight' && $this->blankWeight($w)) {
                $data[$f] = null; // derive from net metal
                continue;
            }
            $data[$f] = (string) $units->parse($w ?? 0);
        }

        if (($data['gold_purity'] ?? null) === null && ! empty($data['karat'])) {
            $data['gold_purity'] = GoldCalc::purityForKarat($data['karat']);
        }
        $data['gold_purity'] ??= 0;
        $data['solder_purity'] ??= 0;
        $data['stone_charges'] ??= 0;
        $data['other_charges'] ??= 0;

        $comp = GoldCalc::composition($data);
        if ($comp['errors']) {
            throw ValidationException::withMessages(['weights' => implode(' ', $comp['errors'])]);
        }
        $v = $comp['values'];
        $data['net_metal_weight'] = $v['net_metal_weight'];
        $data['gold_alloy_weight'] = $v['gold_alloy_weight'];
        $data['fine_gold_weight'] = $v['fine_gold_weight'];
        $data['calculated_purity'] = $v['calculated_purity'];
        $data['warnings'] = $comp['warnings'] ?: null;
        $data['entered_weights'] = $entered;

        // Verified purity is only changed when the user actually sends a value for it.
        if ($item && ! $request->has('verified_purity')) {
            unset($data['verified_purity']);
        }
        if ($this->can('costs.view') && array_key_exists('purchase_cost', $raw)) {
            $data['purchase_cost'] = $raw['purchase_cost'] ?? 0;
        }

        return $data;
    }

    protected function storePhotos(Request $request): array
    {
        $paths = [];
        foreach ((array) $request->file('photos', []) as $file) {
            $paths[] = $file->store('jewellery/'.$this->tenant()->id, 'public');
        }

        return $paths;
    }
}

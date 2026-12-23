<?php

namespace App\Http\Controllers;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Unit;
use Illuminate\Http\Request;
use Inertia\Inertia;

class CatalogController extends Controller
{
    protected const MODELS = ['categories' => Category::class, 'brands' => Brand::class, 'units' => Unit::class];

    public function index(string $type)
    {
        $model = self::MODELS[$type];
        $items = $model::query()->orderBy('name')->get();

        if ($type !== 'units') {
            $fk = $type === 'categories' ? 'category_id' : 'brand_id';
            $counts = \App\Models\Product::query()->selectRaw("{$fk} as k, COUNT(*) as c")->groupBy($fk)->pluck('c', 'k');
        } else {
            $counts = \App\Models\Product::query()->selectRaw('unit_id as k, COUNT(*) as c')->groupBy('unit_id')->pluck('c', 'k');
        }
        $items->each(fn ($i) => $i->products_count = (int) ($counts[$i->id] ?? 0));

        return Inertia::render('Catalog/Index', ['type' => $type, 'items' => $items]);
    }

    public function store(Request $request, string $type)
    {
        $data = $this->validated($request, $type);
        if ($type === 'categories') {
            $data['discount_percent'] = round((float) ($data['discount_percent'] ?? 0), 2);
        }
        self::MODELS[$type]::create($data);

        return back()->with('success', ucfirst(rtrim($type === 'categories' ? 'category' : $type, 's')).' saved.');
    }

    public function update(Request $request, string $type, int $id)
    {
        $item = self::MODELS[$type]::findOrFail($id);
        $data = $this->validated($request, $type);
        if ($type === 'categories') {
            $data['discount_percent'] = round((float) ($data['discount_percent'] ?? 0), 2);
            if ((float) $item->discount_percent !== (float) $data['discount_percent']) {
                \App\Models\AuditLog::record('category.discount', $item, "Category {$item->name} discount {$item->discount_percent}% -> {$data['discount_percent']}%");
            }
        }
        $item->update($data);

        return back()->with('success', 'Saved.');
    }

    public function destroy(string $type, int $id)
    {
        self::MODELS[$type]::findOrFail($id)->delete();

        return back()->with('success', 'Deleted.');
    }

    protected function validated(Request $request, string $type): array
    {
        return $type === 'units'
            ? $request->validate(['name' => ['required', 'string', 'max:100'], 'short_name' => ['required', 'string', 'max:20']])
            : $request->validate(['name' => ['required', 'string', 'max:100'], 'description' => ['nullable', 'string', 'max:191']]
                + ($type === 'categories' ? ['discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100']] : []));
    }
}

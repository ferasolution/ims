<?php

namespace App\Http\Controllers;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Shared CRUD for suppliers and customers.
 */
abstract class PartyController extends Controller
{
    /** @return class-string<Model> */
    abstract protected function model(): string;

    abstract protected function type(): string; // suppliers | customers

    abstract protected function totalsQuery(array $ids): array; // id => [total, due, count]

    public function index(Request $request)
    {
        $model = $this->model();
        $parties = $model::query()
            ->when($request->query('search'), fn ($q, $v) => $q->where(fn ($w) => $w->where('name', 'like', "%{$v}%")
                ->orWhere('company', 'like', "%{$v}%")->orWhere('email', 'like', "%{$v}%")->orWhere('phone', 'like', "%{$v}%")))
            ->orderBy('name')->paginate(20)->withQueryString();

        $totals = $this->totalsQuery(collect($parties->items())->pluck('id')->all());
        $parties->getCollection()->transform(function ($p) use ($totals) {
            $t = $totals[$p->id] ?? null;
            $p->orders_count = (int) ($t->c ?? 0);
            $p->orders_total = (float) ($t->total ?? 0);
            $p->balance_due = (float) ($t->due ?? 0);

            return $p;
        });

        return Inertia::render('Parties/Index', [
            'type' => $this->type(),
            'parties' => $parties,
            'filters' => $request->only('search'),
        ]);
    }

    public function store(Request $request)
    {
        $this->model()::create($this->validated($request));

        return back()->with('success', ucfirst(rtrim($this->type(), 's')).' added.');
    }

    public function update(Request $request, int $id)
    {
        $this->model()::findOrFail($id)->update($this->validated($request));

        return back()->with('success', 'Saved.');
    }

    public function destroy(int $id)
    {
        $this->model()::findOrFail($id)->delete();

        return back()->with('success', 'Deleted.');
    }

    protected function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'company' => ['nullable', 'string', 'max:191'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:191'],
            'tax_number' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
    }
}

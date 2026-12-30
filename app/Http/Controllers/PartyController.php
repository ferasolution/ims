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
                ->orWhere('company', 'like', "%{$v}%")->orWhere('email', 'like', "%{$v}%")->orWhere('phone', 'like', "%{$v}%")
                ->when($this->type() === 'customers', fn ($x) => $x->orWhere('code', 'like', "%{$v}%"))))
            ->orderBy('name')->paginate(20)->withQueryString();

        $totals = $this->totalsQuery(collect($parties->items())->pluck('id')->all());
        $ledger = $this->tenant()->isPharmacy();
        $parties->getCollection()->transform(function ($p) use ($totals, $ledger, $model) {
            $t = $totals[$p->id] ?? null;
            $p->orders_count = (int) ($t->c ?? 0);
            $p->orders_total = (float) ($t->total ?? 0);
            // pharmacy: full ledger balance, so opening balances and on-account payments count too
            $p->balance_due = $ledger ? (float) $model::ledgerBalance($p->id) : (float) ($t->due ?? 0);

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
        $data = $this->validated($request);
        if ($this->type() === 'customers' && empty($data['code']) && $this->tenant()->isPharmacy()) {
            $data['code'] = \App\Services\DocumentNumber::next(\App\Models\Customer::class, 'code', 'C');
        }
        $this->model()::create($data);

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
        $extra = $this->type() === 'customers'
            ? ['code' => ['nullable', 'string', 'max:30'], 'discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'], 'age' => ['nullable', 'integer', 'min:0', 'max:130'], 'gender' => ['nullable', 'in:male,female,other']]
            : ['is_local' => ['boolean']];
        $data = $request->validate($extra + [
            'name' => ['required', 'string', 'max:191'],
            'company' => ['nullable', 'string', 'max:191'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:191'],
            'tax_number' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'opening_balance' => ['nullable', 'numeric', 'min:-99999999', 'max:99999999'],
        ]);
        $data['opening_balance'] = round((float) ($data['opening_balance'] ?? 0), 2);
        if ($this->type() === 'customers') {
            $data['discount_percent'] = $data['discount_percent'] ?? 0;
        } else {
            $data['is_local'] = $request->boolean('is_local');
        }

        return $data;
    }
}

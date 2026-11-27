<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Sale;

class CustomerController extends PartyController
{
    protected function model(): string
    {
        return Customer::class;
    }

    protected function type(): string
    {
        return 'customers';
    }

    protected function totalsQuery(array $ids): array
    {
        if ($this->tenant()->isJewellery()) {
            $inv = \App\Models\JwInvoice::whereIn('customer_id', $ids)->groupBy('customer_id')
                ->selectRaw('customer_id as id, COUNT(*) as c, SUM(grand_total) as total')->get()->keyBy('id');
            $bal = \App\Models\LedgerEntry::where('party_type', 'customer')->whereIn('party_id', $ids)->groupBy('party_id')
                ->selectRaw('party_id, SUM(debit) - SUM(credit) as due')->pluck('due', 'party_id');
            $out = [];
            foreach ($ids as $id) {
                $out[$id] = (object) ['c' => $inv[$id]->c ?? 0, 'total' => $inv[$id]->total ?? 0, 'due' => $bal[$id] ?? 0];
            }

            return $out;
        }

        return Sale::whereIn('customer_id', $ids)->groupBy('customer_id')
            ->selectRaw('customer_id as id, COUNT(*) as c, SUM(grand_total) as total, SUM(grand_total - paid_amount) as due')
            ->get()->keyBy('id')->all();
    }
}

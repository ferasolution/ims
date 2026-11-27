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
        return Sale::whereIn('customer_id', $ids)->groupBy('customer_id')
            ->selectRaw('customer_id as id, COUNT(*) as c, SUM(grand_total) as total, SUM(grand_total - paid_amount) as due')
            ->get()->keyBy('id')->all();
    }
}

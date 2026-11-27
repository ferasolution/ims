<?php

namespace App\Http\Controllers;

use App\Models\Purchase;
use App\Models\Supplier;

class SupplierController extends PartyController
{
    protected function model(): string
    {
        return Supplier::class;
    }

    protected function type(): string
    {
        return 'suppliers';
    }

    protected function totalsQuery(array $ids): array
    {
        return Purchase::whereIn('supplier_id', $ids)->groupBy('supplier_id')
            ->selectRaw('supplier_id as id, COUNT(*) as c, SUM(grand_total) as total, SUM(grand_total - paid_amount) as due')
            ->get()->keyBy('id')->all();
    }
}

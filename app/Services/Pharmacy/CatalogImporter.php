<?php

namespace App\Services\Pharmacy;

use Illuminate\Support\Facades\DB;

/**
 * Bulk-loads a product catalog (from the client's Excel files) straight into the tables.
 * Each row: c = category, n = name, p = sale price, q = quantity in hand, m = 1 when the column was "MAX QUANTITY".
 * Fast enough for ~12,000 items inside one web request (chunked inserts, no per-row Eloquent).
 */
class CatalogImporter
{
    public function import(int $tenantId, array $rows, string $skuPrefix = 'FH', string $note = 'Opening stock (catalog import)'): array
    {
        $now = now();
        $shop = DB::table('branches')->where('tenant_id', $tenantId)->where(fn ($q) => $q->where('kind', 'shop')->orWhereNull('kind'))->orderBy('id')->first();
        $units = DB::table('units')->where('tenant_id', $tenantId)->pluck('id', 'name');
        $bottle = $units['Bottle'] ?? $units->first();
        $piece = $units['Piece'] ?? $units->first();
        $userId = DB::table('users')->where('tenant_id', $tenantId)->orderBy('id')->value('id');

        // categories and brands (brand = company code before the dot, e.g. MK, MS, BM, WS)
        $cats = DB::table('categories')->where('tenant_id', $tenantId)->pluck('id', 'name')->all();
        $brands = DB::table('brands')->where('tenant_id', $tenantId)->pluck('id', 'name')->all();
        foreach ($rows as $r) {
            if (! isset($cats[$r['c']])) {
                $cats[$r['c']] = DB::table('categories')->insertGetId(['tenant_id' => $tenantId, 'name' => $r['c'], 'created_at' => $now, 'updated_at' => $now]);
            }
            $b = strtoupper(strtok($r['c'], '.'));
            if ($b !== '' && strlen($b) <= 4 && ! isset($brands[$b])) {
                $brands[$b] = DB::table('brands')->insertGetId(['tenant_id' => $tenantId, 'name' => $b, 'created_at' => $now, 'updated_at' => $now]);
            }
        }

        $existing = DB::table('products')->where('tenant_id', $tenantId)->where('sku', 'like', $skuPrefix.'-%')->count();
        $seq = $existing;
        $created = 0;
        $withStock = 0;
        foreach (array_chunk($rows, 400) as $chunk) {
            $insert = [];
            $skus = [];
            foreach ($chunk as $r) {
                $sku = sprintf('%s-%05d', $skuPrefix, ++$seq);
                $skus[$sku] = $r;
                $b = strtoupper(strtok($r['c'], '.'));
                $q = (int) ($r['q'] ?? 0);
                $insert[] = [
                    'tenant_id' => $tenantId, 'category_id' => $cats[$r['c']], 'brand_id' => $brands[$b] ?? null,
                    'unit_id' => preg_match('/\d\s*ML\b/i', $r['n']) ? $bottle : $piece,
                    'name' => mb_substr($r['n'], 0, 190), 'sku' => $sku, 'barcode' => $sku, 'barcode_type' => 'CODE128',
                    'cost_price' => 0, 'price' => round((float) ($r['p'] ?? 0), 2), 'tax_rate' => 0,
                    'alert_quantity' => 1, 'reorder_quantity' => ! empty($r['m']) && $q > 0 ? $q : 0,
                    'is_active' => true, 'created_at' => $now, 'updated_at' => $now,
                ];
            }
            DB::table('products')->insert($insert);
            $ids = DB::table('products')->where('tenant_id', $tenantId)->whereIn('sku', array_keys($skus))->pluck('id', 'sku');
            $created += count($insert);
            if (! $shop) {
                continue;
            }
            $stocks = $batches = $moves = [];
            foreach ($skus as $sku => $r) {
                $q = (int) ($r['q'] ?? 0);
                if ($q <= 0 || ! isset($ids[$sku])) {
                    continue;
                }
                $withStock++;
                $pid = $ids[$sku];
                $stocks[] = ['tenant_id' => $tenantId, 'product_id' => $pid, 'branch_id' => $shop->id, 'quantity' => $q, 'created_at' => $now, 'updated_at' => $now];
                $batches[] = ['tenant_id' => $tenantId, 'product_id' => $pid, 'branch_id' => $shop->id, 'batch_no' => 'OPENING', 'quantity' => $q, 'cost' => 0, 'created_at' => $now, 'updated_at' => $now];
                $moves[] = ['tenant_id' => $tenantId, 'product_id' => $pid, 'branch_id' => $shop->id, 'user_id' => $userId, 'type' => 'opening', 'quantity' => $q,
                    'balance_after' => $q, 'reference' => 'IMPORT', 'note' => $note, 'created_at' => $now, 'updated_at' => $now];
            }
            if ($stocks) {
                DB::table('stocks')->insert($stocks);
                DB::table('product_batches')->insert($batches);
                DB::table('stock_movements')->insert($moves);
            }
        }

        return ['products' => $created, 'with_stock' => $withStock, 'categories' => count($cats)];
    }

    public static function load(string $file): array
    {
        $raw = file_get_contents($file);

        return json_decode(str_ends_with($file, '.gz') ? gzdecode($raw) : $raw, true) ?: [];
    }
}

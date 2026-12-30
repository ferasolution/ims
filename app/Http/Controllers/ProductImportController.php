<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Services\DocumentNumber;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Bulk add or update products from an Excel (.xlsx) or CSV file, e.g. a company's full rate list.
 * Existing items (same code, barcode or name) get the new rates; new items are created.
 * A quantity column adds that much stock.
 */
class ProductImportController extends Controller
{
    /** header aliases => field */
    protected const COLUMNS = [
        'name' => ['name', 'product', 'product name', 'item', 'item name', 'medicine', 'medicine name', 'description'],
        'sku' => ['sku', 'code', 'item code', 'product code'],
        'barcode' => ['barcode', 'bar code'],
        'category' => ['category', 'group', 'type'],
        'brand' => ['company', 'brand', 'manufacturer', 'make'],
        'potency' => ['potency', 'power', 'strength', 'size'],
        'cost' => ['cost', 'cost price', 'purchase', 'purchase price', 'trade price', 'tp'],
        'price' => ['price', 'sale price', 'selling price', 'rate', 'retail', 'retail price', 'mrp'],
        'qty' => ['qty', 'quantity', 'stock', 'add stock', 'opening stock'],
        'batch' => ['batch', 'batch no', 'batch no.'],
        'expiry' => ['expiry', 'exp', 'exp date', 'expiry date'],
    ];

    public function template()
    {
        $rows = [
            ['name', 'company', 'category', 'potency', 'cost', 'price', 'qty', 'batch', 'expiry', 'code', 'barcode'],
            ['Arnica Montana', 'SBL', 'Dilutions', '30', '180', '250', '10', 'A123', '2028-06-30', '', ''],
        ];

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            foreach ($rows as $r) {
                fputcsv($out, $r);
            }
            fclose($out);
        }, 'products-import-template.csv', ['Content-Type' => 'text/csv']);
    }

    public function store(Request $request, StockService $stock)
    {
        $request->validate(['file' => ['required', 'file', 'max:20480']]);
        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        if (! in_array($ext, ['csv', 'txt', 'xlsx'], true)) {
            throw ValidationException::withMessages(['file' => 'Please upload an Excel (.xlsx) or CSV file.']);
        }
        $table = $ext === 'xlsx' ? $this->readXlsx($file->getRealPath()) : $this->readCsv($file->getRealPath());
        if (count($table) < 2) {
            throw ValidationException::withMessages(['file' => 'The file has no rows.']);
        }

        $map = $this->mapHeader(array_shift($table));
        if (! isset($map['name'])) {
            throw ValidationException::withMessages(['file' => 'A "name" column is needed (product / medicine name).']);
        }

        @set_time_limit(600);
        $plan = $this->tenant()->plan;
        $count = Product::count();
        $branchId = $this->branchId();
        $cats = Category::pluck('id', 'name')->mapWithKeys(fn ($id, $n) => [mb_strtolower(trim($n)) => $id])->all();
        $brands = Brand::pluck('id', 'name')->mapWithKeys(fn ($id, $n) => [mb_strtolower(trim($n)) => $id])->all();
        $res = ['created' => 0, 'updated' => 0, 'stock' => 0, 'skipped' => 0];

        DB::transaction(function () use ($table, $map, &$res, &$cats, &$brands, $plan, &$count, $branchId, $stock) {
            foreach ($table as $row) {
                $v = fn ($f) => isset($map[$f]) ? trim((string) ($row[$map[$f]] ?? '')) : '';
                $name = $v('name');
                if ($name === '') {
                    $res['skipped']++;

                    continue;
                }
                $num = fn ($f) => $v($f) === '' ? null : (float) preg_replace('/[^0-9.\-]/', '', $v($f));

                $catId = null;
                if (($c = $v('category')) !== '') {
                    $key = mb_strtolower($c);
                    $catId = $cats[$key] ??= Category::create(['name' => $c])->id;
                }
                $brandId = null;
                if (($b = $v('brand')) !== '') {
                    $key = mb_strtolower($b);
                    $brandId = $brands[$key] ??= Brand::create(['name' => $b])->id;
                }

                $potency = $v('potency');
                $product = null;
                if ($v('sku') !== '') {
                    $product = Product::where('sku', $v('sku'))->first();
                }
                if (! $product && $v('barcode') !== '') {
                    $product = Product::where('barcode', $v('barcode'))->first();
                }
                if (! $product) {
                    $product = Product::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
                        ->when($potency !== '', fn ($q) => $q->where('potency', $potency))->first();
                }

                $attrs = array_filter([
                    'category_id' => $catId, 'brand_id' => $brandId,
                    'cost_price' => $num('cost'), 'price' => $num('price'),
                    'potency' => $potency !== '' ? $potency : null,
                    'barcode' => $v('barcode') !== '' ? $v('barcode') : null,
                ], fn ($x) => $x !== null);

                if ($product) {
                    $product->update($attrs);
                    $res['updated']++;
                } else {
                    if ($plan && $count >= $plan->max_products) {
                        $res['skipped']++;

                        continue;
                    }
                    $sku = $v('sku') !== '' ? $v('sku') : DocumentNumber::next(Product::class, 'sku', 'IMP');
                    $product = Product::create($attrs + [
                        'name' => mb_substr($name, 0, 190), 'sku' => $sku, 'barcode' => $attrs['barcode'] ?? $sku,
                        'cost_price' => $attrs['cost_price'] ?? 0, 'price' => $attrs['price'] ?? 0,
                        'tax_rate' => 0, 'alert_quantity' => 1, 'is_active' => true,
                    ]);
                    $count++;
                    $res['created']++;
                }

                $qty = $num('qty');
                if ($qty && $qty > 0 && $branchId) {
                    $exp = $v('expiry') !== '' ? $this->date($v('expiry')) : null;
                    $stock->move($product->id, $branchId, $qty, 'opening', 'IMPORT', $product, 'Bulk import',
                        batches: [['batch_no' => $v('batch') ?: 'IMPORT', 'exp_date' => $exp, 'qty' => $qty, 'cost' => (float) $product->cost_price]]);
                    $res['stock']++;
                }
            }
        });

        AuditLog::record('product.import', null, "Bulk import: {$res['created']} new, {$res['updated']} updated, stock added to {$res['stock']}", $res);
        $msg = "Import done: {$res['created']} new, {$res['updated']} updated".($res['stock'] ? ", stock added to {$res['stock']}" : '').($res['skipped'] ? ", {$res['skipped']} rows skipped" : '').'.';

        return back()->with('success', $msg);
    }

    protected function mapHeader(array $header): array
    {
        $map = [];
        foreach ($header as $i => $h) {
            $h = mb_strtolower(trim(preg_replace('/\s+/', ' ', (string) $h)));
            foreach (self::COLUMNS as $field => $aliases) {
                if (! isset($map[$field]) && in_array($h, $aliases, true)) {
                    $map[$field] = $i;
                }
            }
        }

        return $map;
    }

    protected function date(string $v): ?string
    {
        if (is_numeric($v)) { // Excel serial date
            return \Illuminate\Support\Carbon::create(1899, 12, 30)->addDays((int) $v)->toDateString();
        }
        try {
            return \Illuminate\Support\Carbon::parse(str_replace('/', '-', $v))->toDateString();
        } catch (\Throwable) {
            return null;
        }
    }

    protected function readCsv(string $path): array
    {
        $rows = [];
        $fh = fopen($path, 'r');
        $first = fgets($fh);
        rewind($fh);
        $sep = substr_count((string) $first, ';') > substr_count((string) $first, ',') ? ';' : ',';
        while (($r = fgetcsv($fh, 0, $sep)) !== false) {
            if ($rows === [] && isset($r[0])) {
                $r[0] = preg_replace('/^\xEF\xBB\xBF/', '', $r[0]); // BOM
            }
            if (array_filter($r, fn ($x) => trim((string) $x) !== '')) {
                $rows[] = $r;
            }
        }
        fclose($fh);

        return $rows;
    }

    /** Minimal .xlsx reader (first sheet): shared strings + inline values, no extra library needed. */
    protected function readXlsx(string $path): array
    {
        if (! class_exists(\ZipArchive::class)) {
            throw ValidationException::withMessages(['file' => 'Excel files cannot be read on this server. Save the sheet as CSV and upload that.']);
        }
        $zip = new \ZipArchive;
        if ($zip->open($path) !== true) {
            throw ValidationException::withMessages(['file' => 'Could not open the Excel file.']);
        }
        $strings = [];
        if (($xml = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
            $ss = simplexml_load_string($xml);
            foreach ($ss->si as $si) {
                $t = isset($si->t) ? (string) $si->t : '';
                foreach ($si->r ?? [] as $r) {
                    $t .= (string) $r->t;
                }
                $strings[] = $t;
            }
        }
        $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
        if ($sheet === false) {
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $n = $zip->getNameIndex($i);
                if (str_starts_with($n, 'xl/worksheets/sheet')) {
                    $sheet = $zip->getFromName($n);
                    break;
                }
            }
        }
        $zip->close();
        if ($sheet === false) {
            throw ValidationException::withMessages(['file' => 'No sheet found in the Excel file.']);
        }
        $rows = [];
        $sx = simplexml_load_string($sheet);
        foreach ($sx->sheetData->row as $row) {
            $out = [];
            foreach ($row->c as $c) {
                $ref = (string) $c['r'];
                $col = 0;
                foreach (str_split(preg_replace('/\d/', '', $ref)) as $ch) {
                    $col = $col * 26 + (ord($ch) - 64);
                }
                $type = (string) $c['t'];
                $val = $type === 's' ? ($strings[(int) $c->v] ?? '') : ($type === 'inlineStr' ? (string) $c->is->t : (string) $c->v);
                $out[$col - 1] = $val;
            }
            if ($out && array_filter($out, fn ($x) => trim((string) $x) !== '')) {
                $max = max(array_keys($out));
                $rows[] = array_map(fn ($i) => $out[$i] ?? '', range(0, $max));
            }
        }

        return $rows;
    }
}

<?php

use App\Services\Pharmacy\CatalogImporter;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Loads Friends Homoeo Store's own product list (86 Excel files, file name = category). */
return new class extends Migration
{
    public function up(): void
    {
        $tenantId = DB::table('tenants')->where('slug', 'friends-homoeo')->value('id');
        $file = database_path('data/friends-products.json.gz');
        if (! $tenantId || ! is_file($file) || DB::table('products')->where('tenant_id', $tenantId)->where('sku', 'FH-00001')->exists()) {
            return;
        }
        @set_time_limit(300);
        DB::transaction(fn () => app(CatalogImporter::class)->import($tenantId, CatalogImporter::load($file)));
    }

    public function down(): void {}
};

<?php

use Database\Seeders\JewelleryDemoSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Existing installs that already have the retail demo also get the jewellery demo store.
     * Fresh installs seed it from the installer instead (only when the demo box is ticked).
     */
    public function up(): void
    {
        $hasRetailDemo = DB::table('tenants')->whereIn('slug', ['brooklyn-mart', 'demo'])->exists();
        $hasJewellery = DB::table('tenants')->where('slug', JewelleryDemoSeeder::SLUG)->exists();

        if ($hasRetailDemo && ! $hasJewellery && DB::table('plans')->exists()) {
            app(JewelleryDemoSeeder::class)->run();
        }
    }

    public function down(): void
    {
        //
    }
};

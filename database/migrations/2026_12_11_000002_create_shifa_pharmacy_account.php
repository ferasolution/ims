<?php

use Database\Seeders\PharmacyDemoSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** Creates the Shifa Homoeo Pharmacy & Clinic account on installs that already run stores. */
    public function up(): void
    {
        if (DB::table('plans')->exists() && DB::table('tenants')->exists() && ! DB::table('tenants')->where('slug', PharmacyDemoSeeder::SLUG)->exists()) {
            app(PharmacyDemoSeeder::class)->run();
        }
    }

    public function down(): void
    {
        //
    }
};

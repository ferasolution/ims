<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    // The demo store is addressed by its business name, not "demo".
    public function up(): void
    {
        if (! DB::table('tenants')->where('slug', 'brooklyn-mart')->exists()) {
            DB::table('tenants')->where('slug', 'demo')->update(['slug' => 'brooklyn-mart']);
        }
    }

    public function down(): void
    {
        DB::table('tenants')->where('slug', 'brooklyn-mart')->update(['slug' => 'demo']);
    }
};

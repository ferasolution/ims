<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // clinic gives loose medicine without names or prices: only how many tablets / how much liquid
        Schema::table('clinic_visits', function (Blueprint $table) {
            $table->unsignedSmallInteger('med_tablets')->nullable();
            $table->unsignedSmallInteger('med_syrup_ml')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('clinic_visits', fn (Blueprint $t) => $t->dropColumn(['med_tablets', 'med_syrup_ml']));
    }
};

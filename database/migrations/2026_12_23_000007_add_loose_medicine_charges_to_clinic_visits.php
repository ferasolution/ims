<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // charge for the loose clinic medicine: how many (bottles / packs) x rate
        Schema::table('clinic_visits', function (Blueprint $table) {
            $table->decimal('med_tablets_qty', 8, 2)->nullable();
            $table->decimal('med_tablets_rate', 12, 2)->nullable();
            $table->decimal('med_syrup_qty', 8, 2)->nullable();
            $table->decimal('med_syrup_rate', 12, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('clinic_visits', fn (Blueprint $t) => $t->dropColumn(['med_tablets_qty', 'med_tablets_rate', 'med_syrup_qty', 'med_syrup_rate']));
    }
};

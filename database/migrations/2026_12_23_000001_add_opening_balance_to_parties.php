<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // customer: amount they already owed us; supplier: amount we already owed them, when the account was opened
        Schema::table('customers', fn (Blueprint $t) => $t->decimal('opening_balance', 14, 2)->default(0));
        Schema::table('suppliers', fn (Blueprint $t) => $t->decimal('opening_balance', 14, 2)->default(0));
        Schema::table('categories', fn (Blueprint $t) => $t->decimal('discount_percent', 5, 2)->default(0));
    }

    public function down(): void
    {
        Schema::table('customers', fn (Blueprint $t) => $t->dropColumn('opening_balance'));
        Schema::table('suppliers', fn (Blueprint $t) => $t->dropColumn('opening_balance'));
        Schema::table('categories', fn (Blueprint $t) => $t->dropColumn('discount_percent'));
    }
};

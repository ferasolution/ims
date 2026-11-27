<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Jewellery mode: individual pieces with weight/purity composition, daily metal rates,
 * jewellery invoices with frozen rate snapshots, old gold purchase/exchange, party ledger and audit trail.
 * Weights are stored in grams with 6 decimals; money with 2 decimals.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->string('business_type', 20)->default('retail')->after('slug');
        });

        Schema::table('branches', function (Blueprint $table) {
            $table->boolean('is_locked')->default(false)->after('is_active');
        });

        Schema::create('metal_rates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->dateTime('effective_at');
            $table->decimal('gold24_sell_tola', 14, 2);
            $table->decimal('gold24_buy_tola', 14, 2);
            $table->decimal('silver_sell_tola', 14, 2)->default(0);
            $table->decimal('silver_buy_tola', 14, 2)->default(0);
            $table->json('karat_rates')->nullable(); // {"22":{"sell":..,"buy":..}} per tola overrides
            $table->string('note')->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'effective_at']);
        });

        Schema::create('jw_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('item_code', 40);
            $table->string('barcode', 64)->nullable();
            $table->string('name');
            $table->string('design_no')->nullable();
            $table->date('entry_date');
            $table->string('status', 20)->default('available'); // available, sold, reserved, returned, repair

            // Composition, grams
            $table->decimal('gross_weight', 16, 6);
            $table->decimal('stone_weight', 16, 6)->default(0);
            $table->decimal('nonmetal_weight', 16, 6)->default(0);
            $table->decimal('net_metal_weight', 16, 6)->default(0);
            $table->decimal('gold_alloy_weight', 16, 6)->default(0);
            $table->string('karat', 10)->nullable(); // declared: 24K, 22K ... or custom
            $table->decimal('gold_purity', 8, 4)->default(0); // declared/selected %
            $table->decimal('verified_purity', 8, 4)->nullable(); // after testing, never auto-overwritten
            $table->decimal('silver_weight', 16, 6)->default(0);
            $table->decimal('copper_weight', 16, 6)->default(0);
            $table->decimal('other_metal_weight', 16, 6)->default(0);
            $table->string('other_metal_desc')->nullable();
            $table->decimal('solder_weight', 16, 6)->default(0);
            $table->decimal('solder_purity', 8, 4)->default(0);
            $table->decimal('fine_gold_weight', 16, 6)->default(0);
            $table->decimal('calculated_purity', 8, 4)->default(0);
            $table->json('entered_weights')->nullable(); // original value + unit per field (audit)
            $table->json('warnings')->nullable();

            // Default pricing for this piece
            $table->string('making_type', 20)->default('per_gram'); // fixed, percent, per_gram, per_piece
            $table->decimal('making_value', 14, 2)->default(0);
            $table->string('wastage_type', 20)->default('percent'); // percent, weight
            $table->decimal('wastage_value', 14, 4)->default(0);
            $table->decimal('stone_charges', 14, 2)->default(0);
            $table->decimal('other_charges', 14, 2)->default(0);

            // Purchase
            $table->decimal('purchase_cost', 14, 2)->default(0);
            $table->string('purchase_ref')->nullable();
            $table->json('photos')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('sold_invoice_id')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'item_code']);
            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'barcode']);
        });

        Schema::create('jw_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('metal_rate_id')->nullable()->constrained()->nullOnDelete();
            $table->string('invoice_no');
            $table->string('request_id', 64)->nullable(); // idempotency key from the till
            $table->dateTime('invoice_date');
            $table->json('rate_snapshot'); // exact rates used, frozen forever
            $table->string('pricing_method', 20);
            $table->decimal('items_total', 14, 2)->default(0);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('tax_total', 14, 2)->default(0);
            $table->decimal('grand_total', 14, 2)->default(0);
            $table->decimal('old_gold_credit', 14, 2)->default(0);
            $table->decimal('payable', 14, 2)->default(0);
            $table->decimal('paid_amount', 14, 2)->default(0);
            $table->decimal('change_amount', 14, 2)->default(0);
            $table->decimal('balance', 14, 2)->default(0);
            $table->decimal('cost_total', 14, 2)->default(0);
            $table->string('payment_status', 20)->default('paid');
            $table->string('status', 20)->default('completed');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['tenant_id', 'invoice_no']);
            $table->unique(['tenant_id', 'request_id']);
            $table->index(['tenant_id', 'invoice_date']);
        });

        Schema::create('jw_invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('jw_invoice_id')->constrained()->cascadeOnDelete();
            $table->foreignId('jw_item_id')->constrained()->cascadeOnDelete();
            $table->string('item_code', 40);
            $table->string('name');
            $table->string('karat', 10)->nullable();
            $table->decimal('purity', 8, 4)->default(0);
            $table->decimal('gross_weight', 16, 6);
            $table->decimal('net_metal_weight', 16, 6);
            $table->decimal('gold_weight', 16, 6);
            $table->decimal('fine_gold_weight', 16, 6);
            $table->decimal('rate_per_gram', 14, 4);
            $table->decimal('metal_value', 14, 2);
            $table->decimal('making_charge', 14, 2)->default(0);
            $table->decimal('wastage_charge', 14, 2)->default(0);
            $table->decimal('stone_charges', 14, 2)->default(0);
            $table->decimal('other_charges', 14, 2)->default(0);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('tax', 14, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->decimal('cost', 14, 2)->default(0);
            $table->boolean('price_overridden')->default(false);
            $table->string('override_reason')->nullable();
            $table->json('breakdown')->nullable();
            $table->timestamps();
        });

        Schema::create('old_gold', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('jw_invoice_id')->nullable()->constrained()->nullOnDelete();
            $table->string('reference');
            $table->dateTime('received_at');
            $table->string('type', 20); // purchase, exchange
            $table->string('description');
            $table->string('photo')->nullable();
            $table->decimal('gross_weight', 16, 6);
            $table->decimal('stone_deduction', 16, 6)->default(0);
            $table->decimal('net_weight', 16, 6);
            $table->string('karat', 10)->nullable();
            $table->decimal('tested_purity', 8, 4);
            $table->decimal('fine_gold_weight', 16, 6);
            $table->decimal('buy_rate_per_gram', 14, 4); // 24K buying rate per gram used
            $table->decimal('value', 14, 2);
            $table->decimal('deduction_percent', 6, 3)->default(0);
            $table->decimal('deduction_amount', 14, 2)->default(0);
            $table->decimal('final_amount', 14, 2);
            $table->string('settlement', 20); // cash, credit, exchange
            $table->decimal('cash_paid', 14, 2)->default(0);
            $table->json('rate_snapshot')->nullable();
            $table->json('entered_weights')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'received_at']);
        });

        Schema::create('ledger_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('party_type', 20); // customer, supplier
            $table->unsignedBigInteger('party_id');
            $table->dateTime('entry_date');
            $table->string('type', 30); // invoice, payment, old_gold, cash_out, credit_used, adjustment
            $table->string('reference')->nullable();
            $table->nullableMorphs('source');
            $table->decimal('debit', 14, 2)->default(0);  // party owes the shop
            $table->decimal('credit', 14, 2)->default(0); // shop owes / party paid
            $table->string('note')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->index(['tenant_id', 'party_type', 'party_id']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 60);
            $table->nullableMorphs('subject');
            $table->string('summary')->nullable();
            $table->json('data')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'created_at']);
        });
    }

    public function down(): void
    {
        foreach (['audit_logs', 'ledger_entries', 'old_gold', 'jw_invoice_items', 'jw_invoices', 'jw_items', 'metal_rates'] as $t) {
            Schema::dropIfExists($t);
        }
        Schema::table('branches', fn (Blueprint $t) => $t->dropColumn('is_locked'));
        Schema::table('tenants', fn (Blueprint $t) => $t->dropColumn('business_type'));
    }
};

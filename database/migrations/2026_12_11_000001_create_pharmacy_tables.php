<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pharmacy & clinic mode (homoeopathic shop + dispensary):
 * batch/expiry stock, loose dispensing, clinic visits with doctor split, cash & bank accounts,
 * expenses, owners/partners with drawings. Quantities move to 4 decimals for loose sales (e.g. 10 ml of a 30 ml bottle).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->string('kind', 20)->default('shop')->after('code'); // shop, clinic
        });

        Schema::table('products', function (Blueprint $table) {
            $table->string('potency', 30)->nullable()->after('name');
            $table->string('form', 40)->nullable()->after('potency'); // dilution, mother tincture, tablets ...
            $table->string('manufacturer')->nullable()->after('form');
            $table->decimal('pack_size', 12, 3)->default(1)->after('alert_quantity');
            $table->string('loose_unit', 10)->nullable()->after('pack_size'); // ml, tab, g
            $table->decimal('loose_price', 12, 2)->default(0)->after('loose_unit'); // per loose unit
            $table->boolean('allow_loose')->default(false)->after('loose_price');
            $table->decimal('reorder_quantity', 12, 2)->default(0)->after('allow_loose');
            $table->foreignId('supplier_id')->nullable()->after('unit_id')->constrained()->nullOnDelete();
        });

        foreach (['stocks' => ['quantity'], 'stock_movements' => ['quantity', 'balance_after'], 'sale_items' => ['quantity', 'returned_quantity'],
            'purchase_items' => ['quantity'], 'transfer_items' => ['quantity'], 'adjustment_items' => ['quantity'], 'sale_return_items' => ['quantity']] as $t => $cols) {
            Schema::table($t, function (Blueprint $table) use ($cols) {
                foreach ($cols as $c) {
                    $table->decimal($c, 16, 4)->default(0)->change();
                }
            });
        }

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->json('batches')->nullable()->after('note');
        });

        Schema::create('product_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('batch_no', 60);
            $table->date('mfg_date')->nullable();
            $table->date('exp_date')->nullable();
            $table->decimal('quantity', 16, 4)->default(0);
            $table->decimal('cost', 12, 2)->default(0);
            $table->unsignedBigInteger('purchase_id')->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'product_id', 'branch_id']);
            $table->index(['tenant_id', 'exp_date']);
        });

        Schema::table('purchase_items', function (Blueprint $table) {
            $table->string('batch_no', 60)->nullable()->after('product_id');
            $table->date('mfg_date')->nullable()->after('batch_no');
            $table->date('exp_date')->nullable()->after('mfg_date');
        });

        Schema::table('purchases', function (Blueprint $table) {
            $table->boolean('is_market')->default(false)->after('status');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->string('sale_mode', 10)->default('pack')->after('product_id'); // pack, loose
            $table->decimal('loose_qty', 12, 3)->nullable()->after('sale_mode');
            $table->string('loose_unit', 10)->nullable()->after('loose_qty');
            $table->json('batch_info')->nullable()->after('subtotal');
        });

        Schema::table('customers', function (Blueprint $table) {
            $table->string('code', 30)->nullable()->after('name');
            $table->decimal('discount_percent', 5, 2)->default(0)->after('code');
            $table->unsignedSmallInteger('age')->nullable()->after('discount_percent');
            $table->string('gender', 10)->nullable()->after('age');
        });

        Schema::table('suppliers', function (Blueprint $table) {
            $table->boolean('is_local')->default(false)->after('tax_number'); // market / local supplier
        });

        Schema::create('doctors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('qualification')->nullable();
            $table->string('phone')->nullable();
            $table->decimal('fee', 12, 2)->default(0);
            $table->decimal('share_percent', 5, 2)->nullable(); // overrides the default doctor share
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->foreignId('doctor_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
            $table->unsignedBigInteger('clinic_visit_id')->nullable()->after('doctor_id');
        });

        Schema::create('clinic_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('visit_no');
            $table->unsignedInteger('token_no')->default(0);
            $table->string('type', 20); // consultation, counter
            $table->dateTime('visit_date');
            $table->string('patient_name');
            $table->string('patient_phone')->nullable();
            $table->unsignedSmallInteger('patient_age')->nullable();
            $table->string('patient_gender', 10)->nullable();
            $table->text('complaint')->nullable();
            $table->text('prescription')->nullable();
            $table->decimal('fee', 12, 2)->default(0);
            $table->decimal('medicine_total', 12, 2)->default(0);
            $table->decimal('discount', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->decimal('paid_amount', 12, 2)->default(0);
            $table->string('payment_method', 20)->default('cash');
            $table->decimal('doctor_percent', 5, 2)->default(0);
            $table->decimal('doctor_share', 12, 2)->default(0);
            $table->decimal('shop_share', 12, 2)->default(0);
            $table->decimal('clinic_share', 12, 2)->default(0);
            $table->decimal('medicine_cost', 12, 2)->default(0);
            $table->timestamps();
            $table->index(['tenant_id', 'visit_date']);
        });

        Schema::create('accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('type', 20); // cash, bank, wallet
            $table->string('account_no')->nullable();
            $table->decimal('opening_balance', 14, 2)->default(0);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('account_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('account_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->dateTime('entry_date');
            $table->string('type', 30); // sale, receipt, clinic, purchase_payment, expense, drawing, doctor_payout, transfer_in, transfer_out, adjustment
            $table->string('reference')->nullable();
            $table->nullableMorphs('source');
            $table->decimal('amount_in', 14, 2)->default(0);
            $table->decimal('amount_out', 14, 2)->default(0);
            $table->string('note')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->index(['tenant_id', 'account_id', 'entry_date']);
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('category', 60);
            $table->date('expense_date');
            $table->decimal('amount', 14, 2);
            $table->string('description')->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'expense_date']);
        });

        Schema::create('partners', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('role', 40)->default('owner'); // owner, partner, investor, promoter
            $table->decimal('share_percent', 6, 3);
            $table->string('phone')->nullable();
            $table->string('agreement')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('drawings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->date('drawing_date');
            $table->decimal('amount', 14, 2);
            $table->string('note')->nullable();
            $table->timestamps();
        });

        Schema::create('doctor_payouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->date('payout_date');
            $table->decimal('amount', 14, 2);
            $table->string('note')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['doctor_payouts', 'drawings', 'partners', 'expenses', 'account_entries', 'accounts', 'clinic_visits', 'doctors', 'product_batches'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};

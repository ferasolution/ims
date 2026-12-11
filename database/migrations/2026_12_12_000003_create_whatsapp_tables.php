<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_settings', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->text('value')->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('waba_id');
            $table->string('phone_number_id');
            $table->string('business_id')->nullable();
            $table->string('display_phone')->nullable();
            $table->string('verified_name')->nullable();
            $table->string('quality_rating', 20)->nullable();
            $table->text('access_token');
            $table->boolean('coexistence')->default(false);
            $table->string('status', 20)->default('connected');
            $table->json('templates')->nullable();
            $table->text('last_error')->nullable();
            $table->dateTime('connected_at')->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 20); // invoice, visit, reminder, test
            $table->string('to', 30);
            $table->string('template', 80)->nullable();
            $table->nullableMorphs('source');
            $table->string('wamid')->nullable()->index();
            $table->string('status', 20)->default('queued'); // queued, sent, delivered, read, failed
            $table->text('error')->nullable();
            $table->json('params')->nullable();
            $table->foreignId('user_id')->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_messages');
        Schema::dropIfExists('whatsapp_accounts');
        Schema::dropIfExists('platform_settings');
    }
};

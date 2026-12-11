<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clinic_visits', function (Blueprint $table) {
            // waiting = token issued, patient with the doctor; completed = billed at checkout; cancelled = left without billing
            $table->string('status', 20)->default('completed')->after('type');
            $table->text('doctor_notes')->nullable()->after('complaint');
            $table->text('advice')->nullable()->after('prescription'); // medicines to take / buy later
            $table->date('follow_up_date')->nullable()->after('advice');
            $table->dateTime('completed_at')->nullable();
            $table->dateTime('reminder_sent_at')->nullable();
            $table->dateTime('rx_sent_at')->nullable();
            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'follow_up_date']);
        });
    }

    public function down(): void
    {
        Schema::table('clinic_visits', function (Blueprint $table) {
            $table->dropIndex(['tenant_id', 'status']);
            $table->dropIndex(['tenant_id', 'follow_up_date']);
            $table->dropColumn(['status', 'doctor_notes', 'advice', 'follow_up_date', 'completed_at', 'reminder_sent_at', 'rx_sent_at']);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Demo data for the Shifa account: a few recent patients with check-ups due, so the reminders list is not empty. */
return new class extends Migration
{
    public function up(): void
    {
        $tenantId = DB::table('tenants')->where('slug', 'shifa-homoeo')->value('id');
        if (! $tenantId) {
            return;
        }
        $visits = DB::table('clinic_visits')->where('tenant_id', $tenantId)->where('type', 'consultation')->whereNotNull('patient_phone')
            ->where('visit_date', '<', now()->subDays(4))->orderByDesc('visit_date')->limit(7)->get(['id']);
        $offsets = [-2, -1, 0, 0, 1, 2, 3];
        $advice = ['Calc Phos 6X, 4 tabs twice daily after this course', 'Continue same medicine for 2 more weeks', 'Five Phos syrup after meals', null];
        foreach ($visits as $i => $v) {
            DB::table('clinic_visits')->where('id', $v->id)->update([
                'follow_up_date' => now()->addDays($offsets[$i] ?? 3)->toDateString(),
                'prescription' => DB::raw("COALESCE(prescription, '4 drops in a little water, 3 times a day')"),
                'advice' => $advice[$i % count($advice)],
                'completed_at' => DB::raw('visit_date'),
            ]);
        }
    }

    public function down(): void {}
};

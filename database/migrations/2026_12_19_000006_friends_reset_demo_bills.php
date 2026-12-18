<?php

use App\Services\Pharmacy\TransactionReset;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Friends Homoeo Store: clear the demo bills printed while testing the new bill format. */
return new class extends Migration
{
    public function up(): void
    {
        $id = DB::table('tenants')->where('slug', 'friends-homoeo')->value('id');
        if ($id) {
            app(TransactionReset::class)->run($id);
        }
    }

    public function down(): void {}
};

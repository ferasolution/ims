<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** The homoeo pharmacy demo account now carries the client's own name, address and logo. */
return new class extends Migration
{
    public function up(): void
    {
        $tenant = DB::table('tenants')->where('slug', 'shifa-homoeo')->first();
        if (! $tenant) {
            return;
        }
        // uploads/ is not in git, so the logo ships in public/brand and is copied into the store's uploads
        $src = public_path('brand/friends-homoeo.png');
        $dir = public_path('uploads/logos');
        if (is_file($src)) {
            if (! is_dir($dir)) {
                @mkdir($dir, 0755, true);
            }
            @copy($src, $dir.'/friends-homoeo.png');
        }
        $address = 'Shop # 6, 5C, Street # 1, Jinnah Women University, Opp. Matric Board Office, North Nazimabad, Karachi';
        $settings = json_decode($tenant->settings ?? '{}', true) ?: [];
        $settings['tagline'] = 'Whole Saler & Retailer';
        $settings['receipt_footer'] = 'A Century of Health & Goodness. Thank you for visiting Friends Homoeo Store.';
        $settings['shop_whatsapp'] = $settings['shop_whatsapp'] ?? '';

        DB::table('tenants')->where('id', $tenant->id)->update([
            'name' => 'Friends Homoeo Store',
            'phone' => '021-36611991',
            'email' => 'info@friendshomoeo.com',
            'address' => $address,
            'logo' => 'logos/friends-homoeo.png',
            'settings' => json_encode($settings),
            'updated_at' => now(),
        ]);
        DB::table('branches')->where('tenant_id', $tenant->id)->update(['address' => $address, 'phone' => '021-36611991']);
        DB::table('branches')->where('tenant_id', $tenant->id)->where('kind', 'shop')->update(['name' => 'Friends Homoeo Store']);
        DB::table('branches')->where('tenant_id', $tenant->id)->where('kind', 'clinic')->update(['name' => 'Friends Clinic / Dispensary']);
        foreach (['customers', 'suppliers'] as $t) {
            DB::table($t)->where('tenant_id', $tenant->id)->where('address', 'Lahore')->update(['address' => 'Karachi']);
        }
        DB::table('suppliers')->where('tenant_id', $tenant->id)->where('address', 'Urdu Bazar, Lahore')->update(['address' => 'Urdu Bazar, Karachi']);
        if (DB::getSchemaBuilder()->hasTable('partners')) {
            DB::table('partners')->where('tenant_id', $tenant->id)->where('role', 'owner')->update(['phone' => '021-36611991']);
        }
    }

    public function down(): void {}
};

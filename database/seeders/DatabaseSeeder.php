<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Local/dev seeding. Production installs go through public/install.php. */
    public function run(): void
    {
        $this->call(PlatformSeeder::class);

        User::updateOrCreate(['email' => 'owner@ferasolution.com'], [
            'name' => 'Platform Owner',
            'password' => 'password',
            'is_platform_admin' => true,
            'is_active' => true,
        ]);

        $this->call(DemoSeeder::class);
        $this->call(JewelleryDemoSeeder::class);
        $this->call(PharmacyDemoSeeder::class);
    }
}

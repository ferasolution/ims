<?php

namespace App\Support;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;

/**
 * After each deploy, CI writes the commit SHA to bootstrap/deploy-version.
 * The first web request that sees a new version runs pending migrations once.
 * This avoids calling the server from GitHub (blocked by the host firewall).
 */
class AutoMigrate
{
    public static function run(): void
    {
        $base = base_path();
        $versionFile = $base.'/bootstrap/deploy-version';
        $doneFile = storage_path('deployed-version');

        if (! is_file($base.'/storage/installed') || ! is_file($versionFile)) {
            return;
        }

        $version = trim((string) @file_get_contents($versionFile));
        if ($version === '' || $version === trim((string) @file_get_contents($doneFile))) {
            return;
        }

        $lock = @fopen(storage_path('deploy.lock'), 'c');
        if (! $lock || ! flock($lock, LOCK_EX | LOCK_NB)) {
            return; // another request is already migrating
        }

        try {
            if ($version !== trim((string) @file_get_contents($doneFile))) {
                Artisan::call('migrate', ['--force' => true]);
                Artisan::call('view:clear');
                file_put_contents($doneFile, $version);
            }
        } catch (\Throwable $e) {
            Log::error('Auto-migrate after deploy failed: '.$e->getMessage());
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}

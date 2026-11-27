<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;

/**
 * Called by the GitHub deploy workflow after files are uploaded: runs new migrations and clears caches.
 */
class DeployController extends Controller
{
    public function refresh(Request $request)
    {
        $key = (string) config('app.deploy_key');
        abort_if($key === '' || ! hash_equals($key, (string) $request->header('X-Deploy-Key')), 403);

        Artisan::call('migrate', ['--force' => true]);
        $migrate = Artisan::output();
        Artisan::call('optimize:clear');

        return response()->json(['ok' => true, 'migrate' => trim($migrate)]);
    }
}

<?php

namespace App\Http\Middleware;

use App\Models\Branch;
use App\Models\Tenant;
use App\Support\Tenancy;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves /{tenant}/... from the URL, checks the signed-in user belongs to it,
 * picks the working branch and removes {tenant} from controller arguments.
 */
class ResolveTenant
{
    public function handle(Request $request, Closure $next): Response
    {
        $route = $request->route();
        $param = $route->parameter('tenant');
        $tenant = $param instanceof Tenant ? $param : Tenant::where('slug', $param)->first();

        abort_unless($tenant, 404);

        $user = $request->user();
        abort_unless($user && (int) $user->tenant_id === (int) $tenant->id, 403, 'You do not have access to this store.');

        if (! $user->is_active) {
            Auth::logout();

            return redirect('/login')->withErrors(['email' => 'Your account is disabled.']);
        }

        if (! $tenant->isUsable()) {
            abort(403, 'This store account is suspended. Please contact Fera Solution support.');
        }

        $tenancy = app(Tenancy::class);
        $tenancy->set($tenant);

        // Store-local time (e.g. Asia/Karachi for Pakistani shops)
        $tz = $tenant->setting('timezone');
        if ($tz && in_array($tz, timezone_identifiers_list(), true)) {
            config(['app.timezone' => $tz]);
            date_default_timezone_set($tz);
        }

        // Working branch: admins / all-branch roles may switch, others stay on their own branch.
        $branches = Branch::where('is_active', true)->where('is_locked', false)->orderBy('id')->get();
        $branch = null;
        if ($user->canAccessAllBranches()) {
            $branch = $branches->firstWhere('id', (int) $request->session()->get('branch_id'));
        } else {
            $branch = $branches->firstWhere('id', (int) $user->branch_id);
        }
        $branch ??= $branches->first();
        $tenancy->setBranch($branch);

        URL::defaults(['tenant' => $tenant->slug]);
        $route->forgetParameter('tenant');

        if ($tenant->isPharmacy() && $request->isMethod('GET')) {
            \App\Services\WhatsApp\AutoSender::dailyReminders($tenant);
        }

        return $next($request);
    }
}

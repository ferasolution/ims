<?php

namespace App\Http\Middleware;

use App\Models\Branch;
use App\Models\Tenant;
use App\Support\Tenancy;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sets the store (tenant) from the signed-in user's account and picks the working branch.
 */
class ResolveTenant
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && ! $user->tenant_id && $user->is_platform_admin) {
            return redirect('/platform');
        }

        $tenant = $user?->tenant_id ? Tenant::find($user->tenant_id) : null;
        abort_unless($tenant, 403, 'Your account is not linked to a store.');

        if (! $user->is_active) {
            Auth::logout();

            return redirect('/login')->withErrors(['email' => 'Your account is disabled.']);
        }

        if (! $tenant->isUsable()) {
            abort(403, 'This store account is suspended. Please contact Fera Solution support.');
        }

        $tenancy = app(Tenancy::class);
        $tenancy->set($tenant);

        // Working branch: admins / all-branch roles may switch, others stay on their own branch.
        $branches = Branch::where('is_active', true)->orderBy('id')->get();
        $branch = null;
        if ($user->canAccessAllBranches()) {
            $branch = $branches->firstWhere('id', (int) $request->session()->get('branch_id'));
        } else {
            $branch = $branches->firstWhere('id', (int) $user->branch_id);
        }
        $branch ??= $branches->first();
        $tenancy->setBranch($branch);

        return $next($request);
    }
}

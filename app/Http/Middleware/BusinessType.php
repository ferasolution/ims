<?php

namespace App\Http\Middleware;

use App\Support\Tenancy;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Keeps retail-only and jewellery-only screens apart: "biz:jewellery" / "biz:retail". */
class BusinessType
{
    public function handle(Request $request, Closure $next, string $type): Response
    {
        $tenant = app(Tenancy::class)->tenant();
        abort_unless($tenant && ($tenant->business_type ?? 'retail') === $type, 404);

        return $next($request);
    }
}

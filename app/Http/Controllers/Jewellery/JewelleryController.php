<?php

namespace App\Http\Controllers\Jewellery;

use App\Http\Controllers\Controller;
use App\Services\Jewellery\JewelleryContext;

abstract class JewelleryController extends Controller
{
    protected function ctx(): JewelleryContext
    {
        return app(JewelleryContext::class);
    }

    protected function can(string $perm): bool
    {
        return (bool) auth()->user()?->hasPermission($perm);
    }
}

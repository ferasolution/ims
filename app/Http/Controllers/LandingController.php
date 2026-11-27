<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use Inertia\Inertia;

class LandingController extends Controller
{
    public function index()
    {
        return Inertia::render('Landing', [
            'plans' => Plan::where('is_active', true)->orderBy('sort')->get(),
        ]);
    }
}

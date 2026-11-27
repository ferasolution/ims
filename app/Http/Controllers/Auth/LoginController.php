<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LoginController extends Controller
{
    public const DEMO_ACCOUNTS = [
        'admin' => 'admin@demo.com',
        'manager' => 'manager@demo.com',
        'staff' => 'staff@demo.com',
        'jw_owner' => 'owner@alnoor.demo',
        'jw_manager' => 'manager@alnoor.demo',
        'jw_cashier' => 'cashier@alnoor.demo',
        'jw_inventory' => 'stock@alnoor.demo',
    ];

    public function show()
    {
        $emails = User::whereIn('email', array_values(self::DEMO_ACCOUNTS))->pluck('email')->all();

        return Inertia::render('Auth/Login', [
            'demoAvailable' => in_array('admin@demo.com', $emails, true),
            'jewelleryDemo' => in_array('owner@alnoor.demo', $emails, true),
        ]);
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'remember' => ['boolean'],
        ]);

        if (! Auth::attempt(['email' => strtolower($data['email']), 'password' => $data['password']], $data['remember'] ?? false)) {
            throw ValidationException::withMessages(['email' => 'These credentials do not match our records.']);
        }

        return $this->afterLogin($request);
    }

    public function demo(Request $request)
    {
        $role = $request->validate(['role' => ['required', 'in:'.implode(',', array_keys(self::DEMO_ACCOUNTS))]])['role'];
        $user = User::where('email', self::DEMO_ACCOUNTS[$role])->firstOrFail();
        Auth::login($user);

        return $this->afterLogin($request);
    }

    protected function afterLogin(Request $request)
    {
        $user = $request->user();

        if (! $user->is_active) {
            Auth::logout();
            throw ValidationException::withMessages(['email' => 'Your account is disabled. Contact your store admin.']);
        }

        if ($user->tenant_id && $user->tenant?->status === 'suspended') {
            Auth::logout();
            throw ValidationException::withMessages(['email' => 'This store account is suspended. Contact Fera Solution support.']);
        }

        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        return redirect()->intended($user->homeUrl());
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/login');
    }
}

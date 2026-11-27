<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::with(['role:id,name,is_admin', 'branch:id,name'])
            ->where('tenant_id', $this->tenant()->id)
            ->when($request->query('search'), fn ($q, $v) => $q->where(fn ($w) => $w->where('name', 'like', "%{$v}%")->orWhere('email', 'like', "%{$v}%")))
            ->orderBy('name')->get();

        $plan = $this->tenant()->plan;

        return Inertia::render('Users/Index', [
            'users' => $users,
            'roles' => Role::orderBy('name')->get(['id', 'name', 'is_admin']),
            'branches' => Branch::where('is_locked', false)->orderBy('name')->get(['id', 'name']),
            'limit' => $plan?->max_users,
            'filters' => $request->only('search'),
        ]);
    }

    public function store(Request $request)
    {
        $plan = $this->tenant()->plan;
        if ($plan && User::where('tenant_id', $this->tenant()->id)->count() >= $plan->max_users) {
            return back()->with('error', "Your {$plan->name} plan allows {$plan->max_users} users. Upgrade to add more.");
        }

        $data = $this->validated($request);
        User::create($data + ['tenant_id' => $this->tenant()->id, 'is_active' => $request->boolean('is_active', true)]);

        return back()->with('success', 'User created.');
    }

    public function update(Request $request, User $user)
    {
        $this->guard($user);
        $data = $this->validated($request, $user);
        if (empty($data['password'])) {
            unset($data['password']);
        }
        $data['is_active'] = $request->boolean('is_active', true);

        if ($user->id === $request->user()->id) {
            $data['is_active'] = true; // cannot lock yourself out
            $role = Role::find($data['role_id']);
            if (! $role?->is_admin && $user->role?->is_admin) {
                return back()->with('error', 'You cannot remove your own admin role.');
            }
        }
        $user->update($data);

        return back()->with('success', 'User updated.');
    }

    public function destroy(Request $request, User $user)
    {
        $this->guard($user);
        if ($user->id === $request->user()->id) {
            return back()->with('error', 'You cannot delete your own account.');
        }
        $user->delete();

        return back()->with('success', 'User deleted.');
    }

    protected function guard(User $user): void
    {
        abort_unless((int) $user->tenant_id === (int) $this->tenant()->id, 404);
    }

    protected function validated(Request $request, ?User $user = null): array
    {
        $tid = $this->tenant()->id;

        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:191', Rule::unique('users', 'email')->ignore($user?->id)],
            'phone' => ['nullable', 'string', 'max:40'],
            'role_id' => ['required', Rule::exists('roles', 'id')->where('tenant_id', $tid)],
            'branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $tid)->where('is_locked', false)],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:8'],
        ]);
    }
}

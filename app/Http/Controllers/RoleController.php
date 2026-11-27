<?php

namespace App\Http\Controllers;

use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;

class RoleController extends Controller
{
    public function index()
    {
        $roles = Role::orderByDesc('is_admin')->orderBy('name')->get();
        $counts = User::where('tenant_id', $this->tenant()->id)->groupBy('role_id')->selectRaw('role_id, COUNT(*) as c')->pluck('c', 'role_id');
        $roles->each(fn ($r) => $r->users_count = (int) ($counts[$r->id] ?? 0));

        return Inertia::render('Roles/Index', ['roles' => $roles, 'modules' => Role::modulesFor($this->tenant()->business_type)]);
    }

    public function store(Request $request)
    {
        Role::create($this->validated($request));

        return back()->with('success', 'Role created.');
    }

    public function update(Request $request, Role $role)
    {
        if ($role->is_admin) {
            $role->update($request->validate(['name' => ['required', 'string', 'max:60'], 'description' => ['nullable', 'string', 'max:191']]));

            return back()->with('success', 'Admin role always has full access. Name updated.');
        }
        $role->update($this->validated($request));

        return back()->with('success', 'Role updated.');
    }

    public function destroy(Role $role)
    {
        if ($role->is_admin) {
            return back()->with('error', 'The Admin role cannot be deleted.');
        }
        if (User::where('role_id', $role->id)->exists()) {
            return back()->with('error', 'Move the users in this role to another role first.');
        }
        $role->delete();

        return back()->with('success', 'Role deleted.');
    }

    protected function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:191'],
            'all_branches' => ['boolean'],
            'permissions' => ['array'],
            'permissions.*' => ['string'],
        ]);
        $data['permissions'] = array_values(array_intersect($data['permissions'] ?? [], Role::allPermissions()));
        $data['all_branches'] = (bool) ($data['all_branches'] ?? false);

        return $data;
    }
}

<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Read-only activity log. There is deliberately no edit or delete. */
class ActivityController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->only(['search', 'user', 'action', 'from', 'to']);
        $logs = AuditLog::with('user:id,name')
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where('summary', 'like', "%{$v}%"))
            ->when($filters['user'] ?? null, fn ($q, $v) => $q->where('user_id', $v))
            ->when($filters['action'] ?? null, fn ($q, $v) => $q->where('action', 'like', "{$v}%"))
            ->when($filters['from'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '>=', $v))
            ->when($filters['to'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '<=', $v))
            ->latest('id')->paginate(40)->withQueryString();

        return Inertia::render('Pharmacy/Activity', [
            'logs' => $logs, 'filters' => $filters,
            'users' => User::where('tenant_id', $this->tenant()->id)->orderBy('name')->get(['id', 'name']),
            'actions' => AuditLog::query()->selectRaw('DISTINCT action')->orderBy('action')->pluck('action')->map(fn ($a) => explode('.', $a)[0])->unique()->values(),
        ]);
    }
}

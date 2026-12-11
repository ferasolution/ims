<?php

namespace App\Services;

use App\Models\Account;
use App\Models\AccountEntry;
use App\Support\Tenancy;
use Illuminate\Database\Eloquent\Model;

/**
 * Cash & bank book for pharmacy stores. Every receipt and payment lands in an account so the owner
 * always knows how much is in the drawer, the bank and mobile wallets.
 */
class AccountService
{
    public function enabled(): bool
    {
        return app(Tenancy::class)->tenant()?->business_type === 'pharmacy';
    }

    public function forMethod(?string $method): ?Account
    {
        $type = match ($method) {
            'cash' => 'cash',
            'mobile' => 'wallet',
            default => 'bank', // card, bank, cheque
        };
        $q = Account::where('is_active', true);

        return (clone $q)->where('type', $type)->orderByDesc('is_default')->orderBy('id')->first()
            ?? (clone $q)->where('type', $type === 'wallet' ? 'bank' : 'cash')->orderByDesc('is_default')->first()
            ?? (clone $q)->orderByDesc('is_default')->orderBy('id')->first();
    }

    public function receive(?string $method, float $amount, string $type, ?string $reference, ?Model $source = null, ?int $branchId = null, ?string $note = null, $at = null, ?int $accountId = null, ?int $userId = null): ?AccountEntry
    {
        return $this->entry($method, $amount, 0, $type, $reference, $source, $branchId, $note, $at, $accountId, $userId);
    }

    public function pay(?string $method, float $amount, string $type, ?string $reference, ?Model $source = null, ?int $branchId = null, ?string $note = null, $at = null, ?int $accountId = null, ?int $userId = null): ?AccountEntry
    {
        return $this->entry($method, 0, $amount, $type, $reference, $source, $branchId, $note, $at, $accountId, $userId);
    }

    protected function entry(?string $method, float $in, float $out, string $type, ?string $reference, ?Model $source, ?int $branchId, ?string $note, $at, ?int $accountId, ?int $userId): ?AccountEntry
    {
        if (! $this->enabled() || ($in <= 0 && $out <= 0)) {
            return null;
        }
        $account = $accountId ? Account::find($accountId) : $this->forMethod($method);
        if (! $account) {
            return null;
        }
        $e = new AccountEntry([
            'account_id' => $account->id,
            'branch_id' => $branchId,
            'entry_date' => $at ?? now(),
            'type' => $type,
            'reference' => $reference,
            'amount_in' => round($in, 2),
            'amount_out' => round($out, 2),
            'note' => $note,
            'user_id' => $userId ?? auth()->id(),
        ]);
        if ($source) {
            $e->source_type = $source::class;
            $e->source_id = $source->getKey();
        }
        $e->save();

        return $e;
    }
}

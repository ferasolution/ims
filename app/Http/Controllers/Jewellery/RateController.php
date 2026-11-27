<?php

namespace App\Http\Controllers\Jewellery;

use App\Models\AuditLog;
use App\Models\MetalRate;
use App\Support\Jewellery\GoldCalc;
use Illuminate\Http\Request;
use Inertia\Inertia;

class RateController extends JewelleryController
{
    public function index()
    {
        $history = MetalRate::with('user:id,name')->orderByDesc('effective_at')->orderByDesc('id')->paginate(20);

        return Inertia::render('Jewellery/Rates', [
            'current' => $this->ctx()->sheet(),
            'currentRaw' => MetalRate::current(),
            'history' => $history,
            'karats' => array_keys(GoldCalc::KARATS),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'gold24_sell_tola' => ['required', 'numeric', 'min:1'],
            'gold24_buy_tola' => ['required', 'numeric', 'min:1'],
            'silver_sell_tola' => ['nullable', 'numeric', 'min:0'],
            'silver_buy_tola' => ['nullable', 'numeric', 'min:0'],
            'karat_rates' => ['nullable', 'array'],
            'karat_rates.*.sell' => ['nullable', 'numeric', 'min:0'],
            'karat_rates.*.buy' => ['nullable', 'numeric', 'min:0'],
            'effective_at' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:191'],
        ]);
        if ((float) $data['gold24_buy_tola'] > (float) $data['gold24_sell_tola']) {
            return back()->withErrors(['gold24_buy_tola' => 'Buying rate is normally lower than the selling rate. Please check.']);
        }

        $karat = [];
        foreach ($data['karat_rates'] ?? [] as $k => $v) {
            $k = (string) (int) $k;
            if (! empty($v['sell']) || ! empty($v['buy'])) {
                $karat[$k] = array_filter(['sell' => $v['sell'] ?? null, 'buy' => $v['buy'] ?? null], fn ($x) => $x !== null && $x !== '');
            }
        }

        $rate = MetalRate::create([
            'user_id' => auth()->id(),
            'effective_at' => $data['effective_at'] ?? now(),
            'gold24_sell_tola' => $data['gold24_sell_tola'],
            'gold24_buy_tola' => $data['gold24_buy_tola'],
            'silver_sell_tola' => $data['silver_sell_tola'] ?? 0,
            'silver_buy_tola' => $data['silver_buy_tola'] ?? 0,
            'karat_rates' => $karat ?: null,
            'note' => $data['note'] ?? null,
        ]);
        AuditLog::record('rate.created', $rate, 'Gold rate set: 24K sell '.$rate->gold24_sell_tola.' / buy '.$rate->gold24_buy_tola.' per tola', $data);

        return back()->with('success', 'New rates saved. Old invoices keep the rates they were billed at.');
    }
}

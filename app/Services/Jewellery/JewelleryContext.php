<?php

namespace App\Services\Jewellery;

use App\Models\MetalRate;
use App\Models\Tenant;
use App\Support\Jewellery\RateSheet;
use App\Support\Jewellery\Units;
use App\Support\Tenancy;

/** Store settings, unit converter and rate sheets for the current jewellery store. */
class JewelleryContext
{
    public function tenant(): Tenant
    {
        return app(Tenancy::class)->tenant();
    }

    public function settings(): array
    {
        return $this->tenant()->allSettings();
    }

    public function units(): Units
    {
        return new Units($this->settings());
    }

    public function moneyScale(): int
    {
        return (int) ($this->settings()['currency_decimals'] ?? 0);
    }

    public function taxRate(): string
    {
        return (string) ($this->settings()['default_tax_rate'] ?? 0);
    }

    public function pricingMethod(): string
    {
        $m = $this->settings()['pricing_method'] ?? 'fine';

        return in_array($m, ['fine', 'karat', 'metals'], true) ? $m : 'fine';
    }

    public function currentRate(): ?MetalRate
    {
        return MetalRate::current();
    }

    public function sheet(?MetalRate $rate = null): array
    {
        return RateSheet::fromRate($rate ?? $this->currentRate(), $this->settings());
    }
}

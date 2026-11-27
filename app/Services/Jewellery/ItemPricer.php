<?php

namespace App\Services\Jewellery;

use App\Models\JwItem;
use App\Support\Jewellery\GoldCalc;

class ItemPricer
{
    public function __construct(protected JewelleryContext $ctx) {}

    public function price(JwItem $item, ?array $sheet = null, ?string $method = null, array $override = []): array
    {
        return GoldCalc::price(
            $item->calcInput(),
            $sheet ?? $this->ctx->sheet(),
            $method ?? $this->ctx->pricingMethod(),
            $override,
            $this->ctx->moneyScale(),
            $this->ctx->taxRate(),
        );
    }

    /** Compact card data for lists and the POS grid. */
    public function card(JwItem $item, array $sheet, ?string $method = null): array
    {
        $p = $this->price($item, $sheet, $method);

        return [
            'id' => $item->id,
            'item_code' => $item->item_code,
            'barcode' => $item->barcode,
            'name' => $item->name,
            'karat' => $item->karat,
            'status' => $item->status,
            'category_id' => $item->category_id,
            'category' => $item->category?->name,
            'gross_weight' => $item->gross_weight,
            'net_metal_weight' => $item->net_metal_weight,
            'fine_gold_weight' => $item->fine_gold_weight,
            'photo' => $item->photo_urls[0] ?? null,
            'price' => $p['line_total'],
            'making_type' => $item->making_type,
            'making_value' => $item->making_value,
            'wastage_type' => $item->wastage_type,
            'wastage_value' => $item->wastage_value,
            'stone_charges' => $item->stone_charges,
            'other_charges' => $item->other_charges,
        ];
    }
}

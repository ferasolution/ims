<?php

namespace App\Support\Jewellery;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Pakistani jewellery weight units. Everything is stored in grams (6 dp).
 * Conversion factors come from the store settings so the owner can verify the local convention.
 */
class Units
{
    public const UNITS = ['g', 'mg', 'tola', 'masha', 'ratti', 'point'];

    public const DEFAULTS = [
        'tola_g' => '11.6638',
        'masha_g' => '0.9720',
        'ratti_g' => '0.1215',
        'point_g' => '0.01215', // 1 point = 1/10 ratti by default; verify with the shop
    ];

    protected array $factors;

    public function __construct(array $settings = [])
    {
        $this->factors = [
            'g' => '1',
            'mg' => '0.001',
            'tola' => (string) ($settings['tola_g'] ?? self::DEFAULTS['tola_g']),
            'masha' => (string) ($settings['masha_g'] ?? self::DEFAULTS['masha_g']),
            'ratti' => (string) ($settings['ratti_g'] ?? self::DEFAULTS['ratti_g']),
            'point' => (string) ($settings['point_g'] ?? self::DEFAULTS['point_g']),
        ];
    }

    public function factor(string $unit): BigDecimal
    {
        return BigDecimal::of($this->factors[$unit] ?? '1');
    }

    /** Convert an entered value to grams without losing precision. */
    public function toGrams($value, string $unit = 'g'): BigDecimal
    {
        $v = self::dec($value);

        return $v->multipliedBy($this->factor($unit))->toScale(6, RoundingMode::HALF_UP);
    }

    /**
     * Accepts either a plain number (grams) or ['value' => x, 'unit' => 'tola']
     * or a composite ['tola' => 1, 'masha' => 2, 'ratti' => 3].
     */
    public function parse($input): BigDecimal
    {
        if (is_array($input)) {
            if (array_key_exists('value', $input)) {
                return $this->toGrams($input['value'] ?? 0, $input['unit'] ?? 'g');
            }
            $sum = BigDecimal::zero();
            foreach (self::UNITS as $u) {
                if (isset($input[$u]) && $input[$u] !== '') {
                    $sum = $sum->plus($this->toGrams($input[$u], $u));
                }
            }

            return $sum->toScale(6, RoundingMode::HALF_UP);
        }

        return $this->toGrams($input ?? 0, 'g');
    }

    public function fromGrams($grams, string $unit, int $scale = 4): BigDecimal
    {
        return self::dec($grams)->dividedBy($this->factor($unit), $scale, RoundingMode::HALF_UP);
    }

    public function factors(): array
    {
        return $this->factors;
    }

    public static function dec($value): BigDecimal
    {
        if ($value instanceof BigDecimal) {
            return $value;
        }
        $s = trim((string) ($value ?? ''));
        if ($s === '' || ! is_numeric($s)) {
            return BigDecimal::zero();
        }

        return BigDecimal::of($s);
    }
}

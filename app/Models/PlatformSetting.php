<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;

/** Key / value settings for the whole platform (Fera Solution), e.g. the Meta app used for WhatsApp. */
class PlatformSetting extends Model
{
    protected $guarded = [];

    public const SECRET = ['meta_app_secret', 'meta_system_token'];

    public static function settings(): array
    {
        return Cache::rememberForever('platform_settings', function () {
            if (! Schema::hasTable('platform_settings')) {
                return [];
            }

            return static::query()->pluck('value', 'key')->map(function ($v, $k) {
                if ($v !== null && in_array($k, self::SECRET, true)) {
                    try {
                        return Crypt::decryptString($v);
                    } catch (\Throwable) {
                        return null;
                    }
                }

                return $v;
            })->all();
        });
    }

    public static function get(string $key, $default = null)
    {
        return static::settings()[$key] ?? $default;
    }

    public static function put(array $values): void
    {
        foreach ($values as $k => $v) {
            if (in_array($k, self::SECRET, true)) {
                if ($v === null || $v === '') {
                    continue; // keep the saved secret when the field is left blank
                }
                $v = Crypt::encryptString($v);
            }
            static::updateOrCreate(['key' => $k], ['value' => $v]);
        }
        Cache::forget('platform_settings');
    }
}

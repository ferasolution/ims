<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Model;

class DocumentNumber
{
    /**
     * Next sequential number such as INV-000123, scoped to the current tenant by the model's global scope.
     *
     * @param  class-string<Model>  $model
     */
    public static function next(string $model, string $column, string $prefix): string
    {
        $last = $model::query()->where($column, 'like', $prefix.'-%')->orderByDesc('id')->value($column);
        $n = $last ? ((int) substr($last, strlen($prefix) + 1)) + 1 : 1;

        return sprintf('%s-%06d', $prefix, $n);
    }
}

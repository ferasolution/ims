<?php

namespace App\Providers;

use App\Models\User;
use App\Support\Tenancy;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(Tenancy::class);
    }

    public function boot(): void
    {
        Schema::defaultStringLength(191);

        if (! $this->app->runningInConsole()) {
            $this->app->booted(fn () => \App\Support\AutoMigrate::run());
        }
        Model::preventLazyLoading(false);

        foreach ([\App\Models\Product::class, \App\Models\Customer::class, \App\Models\Supplier::class, \App\Models\User::class, \App\Models\Role::class,
            \App\Models\Branch::class, \App\Models\Doctor::class, \App\Models\Account::class, \App\Models\Expense::class, \App\Models\Partner::class,
            \App\Models\Category::class, \App\Models\Purchase::class, \App\Models\Drawing::class, \App\Models\DoctorPayout::class, \App\Models\Tenant::class] as $model) {
            $model::observe(\App\Observers\AuditObserver::class);
        }

        // "can:products.view" style checks resolve against the user's role permissions.
        Gate::before(function (User $user, string $ability) {
            if (str_contains($ability, '.')) {
                return $user->hasPermission($ability) ?: null;
            }

            return null;
        });
    }
}

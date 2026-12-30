<?php

use App\Http\Controllers;
use App\Http\Controllers\Platform;
use Illuminate\Support\Facades\Route;

// Public site, auth and signup
Route::get('/', [Controllers\LandingController::class, 'index'])->name('home');
Route::post('/deploy/refresh', [Controllers\DeployController::class, 'refresh'])->name('deploy.refresh');
Route::get('/webhooks/whatsapp', [Controllers\WhatsAppWebhookController::class, 'verify'])->name('webhooks.whatsapp');
Route::post('/webhooks/whatsapp', [Controllers\WhatsAppWebhookController::class, 'receive']);
// old address of the Friends Homoeo Store account
Route::get('/shifa-homoeo/{path?}', fn (?string $path = null) => redirect('/friends-homoeo/'.$path, 301))->where('path', '.*');

Route::middleware('guest')->group(function () {
    Route::get('/login', [Controllers\Auth\LoginController::class, 'show'])->name('login');
    Route::post('/login', [Controllers\Auth\LoginController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/login/demo', [Controllers\Auth\LoginController::class, 'demo'])->name('login.demo');
    Route::get('/register', [Controllers\Auth\RegisterController::class, 'show'])->name('register');
    Route::post('/register', [Controllers\Auth\RegisterController::class, 'store'])->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [Controllers\Auth\LoginController::class, 'logout'])->name('logout');
    Route::get('/home', fn () => redirect(auth()->user()->homeUrl()))->name('dashboard.home');
});

// Platform owner panel (Fera Solution)
Route::middleware(['auth', 'platform'])->prefix('platform')->name('platform.')->group(function () {
    Route::get('/', [Platform\DashboardController::class, 'index'])->name('dashboard');
    Route::get('/tenants', [Platform\TenantController::class, 'index'])->name('tenants.index');
    Route::get('/tenants/{tenant}', [Platform\TenantController::class, 'show'])->name('tenants.show');
    Route::put('/tenants/{tenant}', [Platform\TenantController::class, 'update'])->name('tenants.update');
    Route::delete('/tenants/{tenant}', [Platform\TenantController::class, 'destroy'])->name('tenants.destroy');
    Route::post('/branches/{branch}/lock', [Platform\TenantController::class, 'toggleBranchLock'])->name('branches.lock');
    Route::post('/users/{user}/password', [Platform\TenantController::class, 'resetPassword'])->name('users.password');
    Route::get('/whatsapp', [Platform\WhatsAppController::class, 'edit'])->name('whatsapp');
    Route::post('/whatsapp', [Platform\WhatsAppController::class, 'update'])->name('whatsapp.update');
    Route::get('/plans', [Platform\PlanController::class, 'index'])->name('plans.index');
    Route::post('/plans', [Platform\PlanController::class, 'store'])->name('plans.store');
    Route::put('/plans/{plan}', [Platform\PlanController::class, 'update'])->name('plans.update');
    Route::delete('/plans/{plan}', [Platform\PlanController::class, 'destroy'])->name('plans.destroy');
    Route::get('/profile', [Controllers\ProfileController::class, 'edit'])->name('profile');
    Route::put('/profile', [Controllers\ProfileController::class, 'update'])->name('profile.update');
});

// Store (tenant) app: /{tenant}/...
Route::middleware(['auth', 'tenant'])
    ->prefix('{tenant}')
    ->where(['tenant' => '[a-z0-9][a-z0-9-]{1,40}'])
    ->group(function () {
        Route::get('/', fn () => redirect()->route('dashboard'));
        Route::get('/dashboard', [Controllers\DashboardController::class, 'index'])->name('dashboard')->middleware('can:dashboard.view');
        Route::post('/branch/switch', [Controllers\BranchController::class, 'switch'])->name('branch.switch');
        Route::get('/profile', [Controllers\ProfileController::class, 'edit'])->name('profile');
        Route::put('/profile', [Controllers\ProfileController::class, 'update'])->name('profile.update');

        // Jewellery mode
        Route::middleware('biz:jewellery')->prefix('jewellery')->name('jw.')->group(function () {
            Route::middleware('can:pos.view')->group(function () {
                Route::get('/pos', [Controllers\Jewellery\PosController::class, 'index'])->name('pos');
                Route::get('/pos/lookup', [Controllers\Jewellery\PosController::class, 'lookup'])->name('pos.lookup');
                Route::get('/pos/customer/{id}', [Controllers\Jewellery\PosController::class, 'customer'])->name('pos.customer');
                Route::post('/pos/quote', [Controllers\Jewellery\PosController::class, 'quote'])->name('pos.quote');
                Route::post('/pos', [Controllers\Jewellery\PosController::class, 'store'])->name('pos.store')->middleware('can:sales.create');
            });

            Route::get('/rates', [Controllers\Jewellery\RateController::class, 'index'])->name('rates.index')->middleware('can:rates.view');
            Route::post('/rates', [Controllers\Jewellery\RateController::class, 'store'])->name('rates.store')->middleware('can:rates.edit');

            Route::post('/items/calc', [Controllers\Jewellery\ItemController::class, 'calc'])->name('items.calc');
            Route::get('/items/labels', [Controllers\Jewellery\ItemController::class, 'labels'])->name('items.labels')->middleware('can:products.view');
            Route::get('/items', [Controllers\Jewellery\ItemController::class, 'index'])->name('items.index')->middleware('can:products.view');
            Route::get('/items/create', [Controllers\Jewellery\ItemController::class, 'create'])->name('items.create')->middleware('can:products.create');
            Route::post('/items', [Controllers\Jewellery\ItemController::class, 'store'])->name('items.store')->middleware('can:products.create');
            Route::get('/items/{item}', [Controllers\Jewellery\ItemController::class, 'show'])->name('items.show')->middleware('can:products.view');
            Route::get('/items/{item}/edit', [Controllers\Jewellery\ItemController::class, 'edit'])->name('items.edit')->middleware('can:products.edit');
            Route::post('/items/{item}', [Controllers\Jewellery\ItemController::class, 'update'])->name('items.update')->middleware('can:products.edit');
            Route::post('/items/{item}/status', [Controllers\Jewellery\ItemController::class, 'status'])->name('items.status')->middleware('can:products.edit');

            Route::get('/invoices', [Controllers\Jewellery\InvoiceController::class, 'index'])->name('invoices.index')->middleware('can:sales.view');
            Route::get('/invoices/{invoice}', [Controllers\Jewellery\InvoiceController::class, 'show'])->name('invoices.show')->middleware('can:sales.view');
            Route::get('/invoices/{invoice}/receipt', [Controllers\Jewellery\InvoiceController::class, 'receipt'])->name('invoices.receipt')->middleware('can:sales.view');
            Route::post('/invoices/{invoice}/payments', [Controllers\Jewellery\InvoiceController::class, 'addPayment'])->name('invoices.payments')->middleware('can:sales.edit');

            Route::get('/old-gold', [Controllers\Jewellery\OldGoldController::class, 'index'])->name('oldgold.index')->middleware('can:oldgold.view');
            Route::get('/old-gold/create', [Controllers\Jewellery\OldGoldController::class, 'create'])->name('oldgold.create')->middleware('can:oldgold.create');
            Route::post('/old-gold/quote', [Controllers\Jewellery\OldGoldController::class, 'quote'])->name('oldgold.quote')->middleware('can:oldgold.create');
            Route::post('/old-gold', [Controllers\Jewellery\OldGoldController::class, 'store'])->name('oldgold.store')->middleware('can:oldgold.create');
            Route::get('/old-gold/{oldGold}', [Controllers\Jewellery\OldGoldController::class, 'show'])->name('oldgold.show')->middleware('can:oldgold.view');

            Route::get('/customers/{id}/ledger', [Controllers\Jewellery\LedgerController::class, 'show'])->name('ledger.show')->middleware('can:customers.view');
            Route::post('/customers/{id}/receipt', [Controllers\Jewellery\LedgerController::class, 'receipt'])->name('ledger.receipt')->middleware('can:sales.edit');
        });

        // Pharmacy & clinic mode
        Route::middleware('biz:pharmacy')->prefix('pharmacy')->name('ph.')->group(function () {
            $P = 'App\\Http\\Controllers\\Pharmacy\\';
            Route::get('/clinic', [$P.'ClinicController', 'index'])->name('clinic.index')->middleware('can:clinic.view');
            Route::get('/clinic/desk', [$P.'ClinicController', 'create'])->name('clinic.create')->middleware('can:clinic.create');
            Route::post('/clinic', [$P.'ClinicController', 'store'])->name('clinic.store')->middleware('can:clinic.create');
            Route::post('/clinic/token', [$P.'ClinicController', 'token'])->name('clinic.token')->middleware('can:clinic.create');
            Route::get('/clinic/{visit}/checkout', [$P.'ClinicController', 'checkout'])->name('clinic.checkout')->middleware('can:clinic.create');
            Route::post('/clinic/{visit}/complete', [$P.'ClinicController', 'complete'])->name('clinic.complete')->middleware('can:clinic.create');
            Route::post('/clinic/{visit}/cancel', [$P.'ClinicController', 'cancel'])->name('clinic.cancel')->middleware('can:clinic.create');
            Route::post('/clinic/{visit}/sent', [$P.'ClinicController', 'sent'])->name('clinic.sent')->middleware('can:clinic.view');
            Route::get('/clinic/{visit}', [$P.'ClinicController', 'show'])->name('clinic.show')->middleware('can:clinic.view');

            Route::get('/doctors', [$P.'DoctorController', 'index'])->name('doctors.index')->middleware('can:clinic.edit');
            Route::post('/doctors', [$P.'DoctorController', 'store'])->name('doctors.store')->middleware('can:clinic.edit');
            Route::put('/doctors/{doctor}', [$P.'DoctorController', 'update'])->name('doctors.update')->middleware('can:clinic.edit');
            Route::post('/doctors/{doctor}/payout', [$P.'DoctorController', 'payout'])->name('doctors.payout')->middleware('can:accounts.create');

            Route::get('/batches', [$P.'BatchController', 'index'])->name('batches.index')->middleware('can:stock.view');
            Route::post('/batches/{batch}/write-off', [$P.'BatchController', 'writeOff'])->name('batches.writeoff')->middleware('can:adjustments.create');
            Route::get('/reorder', [$P.'ReorderController', 'index'])->name('reorder.index')->middleware('can:purchases.view');
            Route::post('/market-purchase', [$P.'MarketPurchaseController', 'store'])->name('market.store')->middleware('can:purchases.create');

            Route::get('/accounts', [$P.'AccountController', 'index'])->name('accounts.index')->middleware('can:accounts.view');
            Route::post('/accounts', [$P.'AccountController', 'store'])->name('accounts.store')->middleware('can:accounts.create');
            Route::post('/accounts/transfer', [$P.'AccountController', 'transfer'])->name('accounts.transfer')->middleware('can:accounts.create');
            Route::get('/accounts/{account}', [$P.'AccountController', 'show'])->name('accounts.show')->middleware('can:accounts.view');
            Route::post('/accounts/{account}/adjust', [$P.'AccountController', 'adjust'])->name('accounts.adjust')->middleware('can:accounts.create');

            Route::get('/expenses', [$P.'ExpenseController', 'index'])->name('expenses.index')->middleware('can:expenses.view');
            Route::post('/expenses', [$P.'ExpenseController', 'store'])->name('expenses.store')->middleware('can:expenses.create');
            Route::post('/expenses/recurring', [$P.'ExpenseController', 'recurring'])->name('expenses.recurring')->middleware('can:settings.edit');
            Route::delete('/expenses/{expense}', [$P.'ExpenseController', 'destroy'])->name('expenses.destroy')->middleware('can:expenses.delete');

            Route::get('/partners', [$P.'PartnerController', 'index'])->name('partners.index')->middleware('can:settings.view');
            Route::post('/partners', [$P.'PartnerController', 'save'])->name('partners.save')->middleware('can:settings.edit');
            Route::post('/drawings', [$P.'PartnerController', 'drawing'])->name('drawings.store')->middleware('can:accounts.create');

            Route::get('/activity', [$P.'ActivityController', 'index'])->name('activity.index')->middleware('can:activity.view');
            Route::get('/reports/{type?}', [$P.'ReportController', 'index'])->name('reports.index')->middleware('can:reports.view');
            Route::get('/customers/{id}/statement', [$P.'StatementController', 'customer'])->name('statement.customer')->middleware('can:customers.view');
            Route::get('/suppliers/{id}/statement', [$P.'StatementController', 'supplier'])->name('statement.supplier')->middleware('can:suppliers.view');
            Route::post('/customers/{id}/payment', [$P.'StatementController', 'customerPay'])->name('statement.customer.pay')->middleware('can:sales.create');
            Route::post('/suppliers/{id}/payment', [$P.'StatementController', 'supplierPay'])->name('statement.supplier.pay')->middleware('can:purchases.create');

            // owner-only undo / corrections (owner checked inside)
            Route::delete('/payments/{payment}', [$P.'CorrectionController', 'payment'])->name('correct.payment');
            Route::post('/purchases/{purchase}/cancel', [$P.'CorrectionController', 'cancelPurchase'])->name('correct.purchase');
            Route::post('/purchases/{purchase}/supplier', [$P.'CorrectionController', 'purchaseSupplier'])->name('correct.purchase.supplier');
            Route::delete('/drawings/{drawing}', [$P.'CorrectionController', 'drawing'])->name('correct.drawing');
            Route::delete('/account-entries/{entry}', [$P.'CorrectionController', 'entry'])->name('correct.entry');
            Route::post('/pos/price', [$P.'CorrectionController', 'price'])->name('pos.price')->middleware('can:pos.view');
        });

        // POS
        Route::middleware('can:pos.view')->group(function () {
            Route::get('/pos', [Controllers\PosController::class, 'index'])->name('pos');
            Route::get('/pos/lookup', [Controllers\PosController::class, 'lookup'])->name('pos.lookup');
            Route::post('/pos', [Controllers\PosController::class, 'store'])->name('pos.store')->middleware('can:sales.create');
        });

        // Products & catalog
        Route::get('/products/search', [Controllers\ProductController::class, 'search'])->name('products.search');
        Route::get('/products/labels', [Controllers\ProductController::class, 'labels'])->name('products.labels')->middleware('can:products.view');
        Route::get('/products/export', [Controllers\ProductController::class, 'export'])->name('products.export')->middleware('can:products.view');
        Route::get('/products/import-template', [Controllers\ProductImportController::class, 'template'])->name('products.import.template')->middleware('can:products.create');
        Route::post('/products/import', [Controllers\ProductImportController::class, 'store'])->name('products.import')->middleware('can:products.create');
        Route::get('/products', [Controllers\ProductController::class, 'index'])->name('products.index')->middleware('can:products.view');
        Route::get('/products/create', [Controllers\ProductController::class, 'create'])->name('products.create')->middleware('can:products.create');
        Route::post('/products', [Controllers\ProductController::class, 'store'])->name('products.store')->middleware('can:products.create');
        Route::get('/products/{product}', [Controllers\ProductController::class, 'show'])->name('products.show')->middleware('can:products.view');
        Route::get('/products/{product}/edit', [Controllers\ProductController::class, 'edit'])->name('products.edit')->middleware('can:products.edit');
        Route::post('/products/{product}', [Controllers\ProductController::class, 'update'])->name('products.update')->middleware('can:products.edit');
        Route::delete('/products/{product}', [Controllers\ProductController::class, 'destroy'])->name('products.destroy')->middleware('can:products.delete');

        Route::get('/catalog/{type}', [Controllers\CatalogController::class, 'index'])->name('catalog.index')->where('type', 'categories|brands|units')->middleware('can:products.view');
        Route::post('/catalog/{type}', [Controllers\CatalogController::class, 'store'])->name('catalog.store')->where('type', 'categories|brands|units')->middleware('can:products.create');
        Route::put('/catalog/{type}/{id}', [Controllers\CatalogController::class, 'update'])->name('catalog.update')->where('type', 'categories|brands|units')->middleware('can:products.edit');
        Route::delete('/catalog/{type}/{id}', [Controllers\CatalogController::class, 'destroy'])->name('catalog.destroy')->where('type', 'categories|brands|units')->middleware('can:products.delete');

        // Stock
        Route::middleware('can:stock.view')->group(function () {
            Route::get('/stock', [Controllers\StockController::class, 'index'])->name('stock.index');
            Route::get('/stock/movements', [Controllers\StockController::class, 'movements'])->name('stock.movements');
            Route::post('/stock/quick-set', [Controllers\StockController::class, 'quickSet'])->name('stock.quick-set')->middleware('can:adjustments.create');
            Route::post('/stock/quick-edit', [Controllers\StockController::class, 'toggleQuickEdit'])->name('stock.quick-edit')->middleware('can:settings.edit');
        });

        // Purchases
        Route::get('/purchases', [Controllers\PurchaseController::class, 'index'])->name('purchases.index')->middleware('can:purchases.view');
        Route::get('/purchases/create', [Controllers\PurchaseController::class, 'create'])->name('purchases.create')->middleware('can:purchases.create');
        Route::post('/purchases', [Controllers\PurchaseController::class, 'store'])->name('purchases.store')->middleware('can:purchases.create');
        Route::get('/purchases/{purchase}', [Controllers\PurchaseController::class, 'show'])->name('purchases.show')->middleware('can:purchases.view');
        Route::post('/purchases/{purchase}/receive', [Controllers\PurchaseController::class, 'receive'])->name('purchases.receive')->middleware('can:purchases.edit');
        Route::post('/purchases/{purchase}/payments', [Controllers\PurchaseController::class, 'addPayment'])->name('purchases.payments')->middleware('can:purchases.edit');
        Route::delete('/purchases/{purchase}', [Controllers\PurchaseController::class, 'destroy'])->name('purchases.destroy')->middleware('can:purchases.delete');

        // Sales
        Route::get('/sales', [Controllers\SaleController::class, 'index'])->name('sales.index')->middleware('can:sales.view');
        Route::get('/sales/create', [Controllers\SaleController::class, 'create'])->name('sales.create')->middleware('can:sales.create');
        Route::post('/sales', [Controllers\SaleController::class, 'store'])->name('sales.store')->middleware('can:sales.create');
        Route::get('/sales/{sale}', [Controllers\SaleController::class, 'show'])->name('sales.show')->middleware('can:sales.view');
        Route::get('/sales/{sale}/receipt', [Controllers\SaleController::class, 'receipt'])->name('sales.receipt')->middleware('can:sales.view');
        Route::post('/sales/{sale}/payments', [Controllers\SaleController::class, 'addPayment'])->name('sales.payments')->middleware('can:sales.edit');

        // Returns
        Route::get('/returns', [Controllers\SaleReturnController::class, 'index'])->name('returns.index')->middleware('can:returns.view');
        Route::get('/sales/{sale}/return', [Controllers\SaleReturnController::class, 'create'])->name('returns.create')->middleware('can:returns.create');
        Route::post('/sales/{sale}/return', [Controllers\SaleReturnController::class, 'store'])->name('returns.store')->middleware('can:returns.create');

        // Transfers & adjustments
        Route::get('/transfers', [Controllers\TransferController::class, 'index'])->name('transfers.index')->middleware('can:transfers.view');
        Route::get('/transfers/create', [Controllers\TransferController::class, 'create'])->name('transfers.create')->middleware('can:transfers.create');
        Route::post('/transfers', [Controllers\TransferController::class, 'store'])->name('transfers.store')->middleware('can:transfers.create');
        Route::get('/transfers/{transfer}', [Controllers\TransferController::class, 'show'])->name('transfers.show')->middleware('can:transfers.view');
        Route::get('/adjustments', [Controllers\AdjustmentController::class, 'index'])->name('adjustments.index')->middleware('can:adjustments.view');
        Route::get('/adjustments/create', [Controllers\AdjustmentController::class, 'create'])->name('adjustments.create')->middleware('can:adjustments.create');
        Route::post('/adjustments', [Controllers\AdjustmentController::class, 'store'])->name('adjustments.store')->middleware('can:adjustments.create');

        // Suppliers & customers
        foreach (['suppliers' => Controllers\SupplierController::class, 'customers' => Controllers\CustomerController::class] as $name => $controller) {
            Route::get("/{$name}", [$controller, 'index'])->name("{$name}.index")->middleware("can:{$name}.view");
            Route::post("/{$name}", [$controller, 'store'])->name("{$name}.store")->middleware("can:{$name}.create");
            Route::put("/{$name}/{id}", [$controller, 'update'])->name("{$name}.update")->middleware("can:{$name}.edit");
            Route::delete("/{$name}/{id}", [$controller, 'destroy'])->name("{$name}.destroy")->middleware("can:{$name}.delete");
        }

        // Reports
        Route::get('/reports/{type?}', [Controllers\ReportController::class, 'index'])->name('reports.index')->middleware('can:reports.view');
        Route::get('/reports/{type}/export', [Controllers\ReportController::class, 'export'])->name('reports.export')->middleware('can:reports.view');

        // Administration
        Route::get('/users', [Controllers\UserController::class, 'index'])->name('users.index')->middleware('can:users.view');
        Route::post('/users', [Controllers\UserController::class, 'store'])->name('users.store')->middleware('can:users.create');
        Route::put('/users/{user}', [Controllers\UserController::class, 'update'])->name('users.update')->middleware('can:users.edit');
        Route::delete('/users/{user}', [Controllers\UserController::class, 'destroy'])->name('users.destroy')->middleware('can:users.delete');

        Route::get('/roles', [Controllers\RoleController::class, 'index'])->name('roles.index')->middleware('can:roles.view');
        Route::post('/roles', [Controllers\RoleController::class, 'store'])->name('roles.store')->middleware('can:roles.create');
        Route::put('/roles/{role}', [Controllers\RoleController::class, 'update'])->name('roles.update')->middleware('can:roles.edit');
        Route::delete('/roles/{role}', [Controllers\RoleController::class, 'destroy'])->name('roles.destroy')->middleware('can:roles.delete');

        Route::get('/branches', [Controllers\BranchController::class, 'index'])->name('branches.index')->middleware('can:branches.view');
        Route::post('/branches', [Controllers\BranchController::class, 'store'])->name('branches.store')->middleware('can:branches.create');
        Route::put('/branches/{branch}', [Controllers\BranchController::class, 'update'])->name('branches.update')->middleware('can:branches.edit');
        Route::delete('/branches/{branch}', [Controllers\BranchController::class, 'destroy'])->name('branches.destroy')->middleware('can:branches.delete');

        Route::get('/settings', [Controllers\SettingController::class, 'index'])->name('settings.index')->middleware('can:settings.view');
        Route::post('/settings', [Controllers\SettingController::class, 'update'])->name('settings.update')->middleware('can:settings.edit');
        Route::get('/whatsapp', [Controllers\WhatsAppController::class, 'index'])->name('whatsapp.index')->middleware('can:settings.view');
        Route::post('/whatsapp/connect', [Controllers\WhatsAppController::class, 'connect'])->name('whatsapp.connect')->middleware('can:settings.edit');
        Route::post('/whatsapp/disconnect', [Controllers\WhatsAppController::class, 'disconnect'])->name('whatsapp.disconnect')->middleware('can:settings.edit');
        Route::post('/whatsapp/templates', [Controllers\WhatsAppController::class, 'templates'])->name('whatsapp.templates')->middleware('can:settings.edit');
        Route::post('/whatsapp/automation', [Controllers\WhatsAppController::class, 'automation'])->name('whatsapp.automation')->middleware('can:settings.edit');
        Route::post('/whatsapp/test', [Controllers\WhatsAppController::class, 'test'])->name('whatsapp.test')->middleware('can:settings.edit');
        Route::post('/whatsapp/sale/{sale}', [Controllers\WhatsAppController::class, 'sendSale'])->name('whatsapp.sale')->middleware('can:sales.view');
        Route::post('/whatsapp/visit/{visit}', [Controllers\WhatsAppController::class, 'sendVisit'])->name('whatsapp.visit')->middleware('can:clinic.view');
        Route::post('/whatsapp/reminder/{visit}', [Controllers\WhatsAppController::class, 'sendReminder'])->name('whatsapp.reminder')->middleware('can:clinic.view');
    });

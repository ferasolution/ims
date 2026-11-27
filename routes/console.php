<?php

use Illuminate\Support\Facades\Artisan;

Artisan::command('ims:about', function () {
    $this->info('Fera StockPro, inventory and POS SaaS by Fera Solution');
});

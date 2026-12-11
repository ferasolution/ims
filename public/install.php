<?php
/**
 * Fera StockPro web installer.
 * Writes .env, runs migrations, creates the platform owner and (optionally) the demo store.
 * Locks itself after a successful install via storage/installed.
 */
declare(strict_types=1);

@set_time_limit(600);
@ini_set('memory_limit', '512M');
session_start();

$base = dirname(__DIR__);
$lock = $base.'/storage/installed';

function h($v): string { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }

function envValue(string $v): string {
    if ($v === '' || preg_match('/^[A-Za-z0-9_.\/:@-]+$/', $v)) {
        return $v;
    }
    return '"'.str_replace(['\\', '"'], ['\\\\', '\\"'], $v).'"';
}

if (file_exists($lock)) {
    $state = 'done';
} else {
    $state = 'form';
}

if (empty($_SESSION['install_token'])) {
    $_SESSION['install_token'] = bin2hex(random_bytes(16));
}

$checks = [
    'PHP 8.2 or newer' => version_compare(PHP_VERSION, '8.2.0', '>='),
    'PDO MySQL extension' => extension_loaded('pdo_mysql'),
    'Mbstring extension' => extension_loaded('mbstring'),
    'OpenSSL extension' => extension_loaded('openssl'),
    'Fileinfo extension' => extension_loaded('fileinfo'),
    'Composer packages fully uploaded (vendor folder)' => (function () use ($base) {
        if (! file_exists($base.'/vendor/autoload.php') || ! file_exists($base.'/vendor/composer/autoload_files.php')) {
            return false;
        }
        foreach ((array) (include $base.'/vendor/composer/autoload_files.php') as $file) {
            if (! file_exists($file)) {
                return false;
            }
        }

        return file_exists($base.'/vendor/laravel/framework/src/Illuminate/Foundation/Application.php');
    })(),
    'Front-end build (public/build)' => file_exists(__DIR__.'/build/manifest.json'),
    'storage/ is writable' => is_writable($base.'/storage'),
    'bootstrap/cache/ is writable' => is_writable($base.'/bootstrap/cache'),
    'Project folder is writable (.env)' => is_writable($base) || (file_exists($base.'/.env') && is_writable($base.'/.env')),
];
$allOk = ! in_array(false, $checks, true);

$errors = [];
$old = $_POST + [
    'app_url' => (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http').'://'.($_SERVER['HTTP_HOST'] ?? 'localhost'),
    'db_host' => 'localhost',
    'db_port' => '3306',
    'db_name' => '',
    'db_user' => '',
    'owner_name' => 'Platform Owner',
    'owner_email' => '',
    'demo' => '1',
];

if ($state === 'form' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (! hash_equals($_SESSION['install_token'], (string) ($_POST['_token'] ?? ''))) {
        $errors[] = 'Session expired, please submit the form again.';
    }
    if (! $allOk) {
        $errors[] = 'Fix the server requirements first.';
    }
    foreach (['app_url', 'db_host', 'db_port', 'db_name', 'db_user', 'owner_name', 'owner_email', 'owner_password'] as $f) {
        if (trim((string) ($_POST[$f] ?? '')) === '') {
            $errors[] = "Field {$f} is required.";
        }
    }
    if (! filter_var($_POST['owner_email'] ?? '', FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Owner email is not valid.';
    }
    if (strlen((string) ($_POST['owner_password'] ?? '')) < 8) {
        $errors[] = 'Owner password must be at least 8 characters.';
    }

    if (! $errors) {
        try {
            $pdo = new PDO(
                sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $_POST['db_host'], $_POST['db_port'], $_POST['db_name']),
                $_POST['db_user'],
                $_POST['db_pass'] ?? '',
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
            );
            $pdo = null;
        } catch (Throwable $e) {
            $errors[] = 'Database connection failed: '.$e->getMessage();
        }
    }

    if (! $errors) {
        try {
            foreach (['storage/app/public', 'storage/framework/cache/data', 'storage/framework/sessions', 'storage/framework/views', 'storage/logs', 'bootstrap/cache'] as $dir) {
                if (! is_dir($base.'/'.$dir)) {
                    mkdir($base.'/'.$dir, 0775, true);
                }
            }
            if (! is_dir(__DIR__.'/uploads')) {
                @mkdir(__DIR__.'/uploads', 0775, true);
            }

            $env = file_get_contents($base.'/.env.example');
            $values = [
                'APP_KEY' => 'base64:'.base64_encode(random_bytes(32)),
                'DEPLOY_KEY' => bin2hex(random_bytes(20)),
                'APP_URL' => rtrim(trim($_POST['app_url']), '/'),
                'DB_HOST' => trim($_POST['db_host']),
                'DB_PORT' => trim($_POST['db_port']),
                'DB_DATABASE' => trim($_POST['db_name']),
                'DB_USERNAME' => trim($_POST['db_user']),
                'DB_PASSWORD' => (string) ($_POST['db_pass'] ?? ''),
            ];
            foreach ($values as $key => $value) {
                $line = $key.'='.envValue($value);
                $env = preg_match("/^{$key}=.*$/m", $env)
                    ? preg_replace("/^{$key}=.*$/m", str_replace(['\\', '$'], ['\\\\', '\\$'], $line), $env)
                    : $env."\n".$line;
            }
            file_put_contents($base.'/.env', $env);

            require $base.'/vendor/autoload.php';
            $app = require $base.'/bootstrap/app.php';
            $kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
            $kernel->bootstrap();

            Illuminate\Support\Facades\Artisan::call('migrate', ['--force' => true]);
            Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'Database\\Seeders\\PlatformSeeder', '--force' => true]);

            App\Models\User::updateOrCreate(
                ['email' => strtolower(trim($_POST['owner_email']))],
                [
                    'name' => trim($_POST['owner_name']),
                    'password' => Illuminate\Support\Facades\Hash::make($_POST['owner_password']),
                    'is_platform_admin' => true,
                    'is_active' => true,
                    'tenant_id' => null,
                ]
            );

            if (! empty($_POST['demo'])) {
                Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'Database\\Seeders\\DemoSeeder', '--force' => true]);
                Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'Database\\Seeders\\JewelleryDemoSeeder', '--force' => true]);
                Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'Database\\Seeders\\PharmacyDemoSeeder', '--force' => true]);
            }

            file_put_contents($lock, date('c'));
            $state = 'done';
            $justInstalled = true;
            $deployKey = $values['DEPLOY_KEY'];
        } catch (Throwable $e) {
            $errors[] = 'Install failed: '.$e->getMessage().' ('.basename($e->getFile()).':'.$e->getLine().')';
        }
    }
}
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Install Fera StockPro</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f1f5f9;color:#0f172a}
.wrap{max-width:720px;margin:40px auto;padding:0 16px}.card{background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:28px;margin-bottom:20px}
h1{margin:0 0 4px;font-size:24px}p.sub{margin:0 0 20px;color:#64748b}h2{font-size:16px;margin:24px 0 12px;color:#334155}
label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px;color:#334155}input[type=text],input[type=email],input[type=password]{width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.btn{background:#4f46e5;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-weight:600;font-size:15px;cursor:pointer;margin-top:20px}
.btn:disabled{opacity:.5}.ok{color:#059669}.bad{color:#dc2626}ul.checks{list-style:none;padding:0;margin:0}ul.checks li{padding:6px 0;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;font-size:14px}
.err{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px 16px;border-radius:8px;margin-bottom:16px;font-size:14px}.success{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:16px;border-radius:8px}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:16px}.logo{width:40px;height:40px;border-radius:10px;background:#4f46e5;color:#fff;display:grid;place-items:center;font-weight:800}
a.btn{display:inline-block;text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
  <div class="brand"><div class="logo">FS</div><div><strong>Fera StockPro</strong><br><small style="color:#64748b">Inventory &amp; POS by Fera Solution</small></div></div>
<?php if ($state === 'done'): ?>
  <div class="card">
    <h1><?= isset($justInstalled) ? 'Installation complete' : 'Already installed' ?></h1>
    <div class="success" style="margin-top:12px">
      Fera StockPro is installed. Sign in with the platform owner account you created.
      <?php if (! empty($_POST['demo']) || ! isset($justInstalled)): ?>
      <br><br>Demo store logins (password <strong>password</strong>): admin@demo.com, manager@demo.com, staff@demo.com
      <?php endif; ?>
    </div>
    <?php if (! empty($deployKey)): ?>
      <div class="err" style="background:#eff6ff;border-color:#bfdbfe;color:#1e3a8a;margin-top:16px">
        <strong>Copy this now, it is shown only once.</strong><br>
        Add it in GitHub as the secret <code>DEPLOY_KEY</code> so every deploy runs new migrations automatically:<br>
        <code style="font-size:15px;user-select:all"><?= h($deployKey) ?></code>
      </div>
    <?php endif; ?>
    <a class="btn" href="/login">Go to login</a>
  </div>
<?php else: ?>
  <div class="card">
    <h1>Install Fera StockPro</h1>
    <p class="sub">Enter your database details. This page locks itself once installation finishes.</p>
    <?php foreach ($errors as $e): ?><div class="err"><?= h($e) ?></div><?php endforeach; ?>

    <h2>Server requirements</h2>
    <?php if (! $allOk): ?><div class="err" style="background:#fffbeb;border-color:#fde68a;color:#92400e">Some files are still missing. If a deploy is running, wait until it finishes on GitHub Actions, then refresh this page.</div><?php endif; ?>
    <ul class="checks">
      <?php foreach ($checks as $name => $ok): ?>
        <li><span><?= h($name) ?></span><strong class="<?= $ok ? 'ok' : 'bad' ?>"><?= $ok ? 'OK' : 'Missing' ?></strong></li>
      <?php endforeach; ?>
    </ul>

    <form method="post" autocomplete="off">
      <input type="hidden" name="_token" value="<?= h($_SESSION['install_token']) ?>">
      <h2>Application</h2>
      <label>App URL</label><input type="text" name="app_url" value="<?= h($old['app_url']) ?>">

      <h2>Database (MySQL)</h2>
      <div class="grid">
        <div><label>Host</label><input type="text" name="db_host" value="<?= h($old['db_host']) ?>"></div>
        <div><label>Port</label><input type="text" name="db_port" value="<?= h($old['db_port']) ?>"></div>
        <div><label>Database name</label><input type="text" name="db_name" value="<?= h($old['db_name']) ?>"></div>
        <div><label>Database user</label><input type="text" name="db_user" value="<?= h($old['db_user']) ?>"></div>
      </div>
      <label>Database password</label><input type="password" name="db_pass" value="">

      <h2>Platform owner (super admin)</h2>
      <div class="grid">
        <div><label>Name</label><input type="text" name="owner_name" value="<?= h($old['owner_name']) ?>"></div>
        <div><label>Email</label><input type="email" name="owner_email" value="<?= h($old['owner_email']) ?>"></div>
      </div>
      <label>Password (min 8 characters)</label><input type="password" name="owner_password" value="">

      <label style="display:flex;gap:8px;align-items:center;font-weight:500;margin-top:16px">
        <input type="checkbox" name="demo" value="1" <?= ! empty($old['demo']) ? 'checked' : '' ?>> Load the demo store (Brooklyn Mart, 3 branches, 60 days of sales)
      </label>

      <button class="btn" type="submit" <?= $allOk ? '' : 'disabled' ?>>Install now</button>
    </form>
  </div>
<?php endif; ?>
</div>
</body>
</html>

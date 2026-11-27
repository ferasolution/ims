# Fera StockPro

Multi-tenant Inventory Management & POS SaaS by **Fera Solution**. Built with Laravel 12, Inertia 2 and React 18.

Live: https://ims.ferasolution.com

## Modules

- **POS**: barcode / QR scanning (USB scanner or phone camera), cash, card and mobile payments, change calculation, 80mm receipts
- **Products & catalog**: categories, brands, units, SKU, EAN-13 / UPC / Code 128 barcodes, label printing, CSV export
- **Multi-branch stock**: per-branch quantities, full movement ledger, transfers between branches, adjustments (damage, expiry, counts)
- **Purchases**: purchase orders, receive into stock, supplier payments and balances
- **Sales & invoices**: B2B invoices with due dates, partial payments, returns that restock automatically
- **Reports**: sales, profit & loss, best sellers, stock valuation, low stock, purchases, staff performance (CSV export)
- **Users, roles & permissions**: Admin / Manager / Staff plus custom roles with module-level permissions and branch scoping
- **SaaS**: every business has its own isolated store (users land on `/dashboard`), plans with limits (branches, users, products), 14-day trial, platform owner panel at `/platform`

## Deployment (GitHub Actions to Bluehost over FTP)

Every push to `main` runs `.github/workflows/deploy.yml`: installs Composer packages, builds the React front-end and uploads the project to the FTP folder of `ims.ferasolution.com`. The root `.htaccess` serves everything from `/public`.

Repository secrets (Settings > Secrets and variables > Actions):

| Secret | Example |
|---|---|
| `FTP_SERVER` | `ftp.ferasolution.com` |
| `FTP_USERNAME` | the FTP account scoped to the ims folder |
| `FTP_PASSWORD` | its password |
| `FTP_PORT` | optional, default `21` |
| `FTP_PROTOCOL` | optional, `ftps` (default) or `ftp` |
| `FTP_SERVER_DIR` | optional, default `./` (end with `/`) |
| `APP_URL` | `https://ims.ferasolution.com` (after install) |
| `DEPLOY_KEY` | shown once by the installer (after install) |

## First install

1. Wait for the first deploy to finish (the first upload includes `vendor/` and takes a while).
2. Open https://ims.ferasolution.com, you are redirected to `/install.php`.
3. Enter the MySQL details, the platform owner login, and tick "Load the demo store".
4. Copy the `DEPLOY_KEY` shown at the end into the GitHub secrets together with `APP_URL`. From then on each deploy also runs new migrations.

Demo logins (password `password`): `admin@demo.com`, `manager@demo.com`, `staff@demo.com`. The login page also has one-click demo buttons.

## Local development

```bash
composer install && npm install
cp .env.example .env && php artisan key:generate
touch storage/installed
php artisan migrate --seed   # platform owner: owner@ferasolution.com / password
npm run dev & php artisan serve
```

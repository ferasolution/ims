import { usePage } from '@inertiajs/react';

export function useCurrency() {
    const { tenant } = usePage().props;
    const symbol = tenant?.settings?.currency_symbol ?? '$';
    const dp = Number(tenant?.settings?.currency_decimals ?? 2);
    // show_paisa: whole amounts stay clean, but 153.75 is shown as 153.75 instead of being rounded to 154
    const min = tenant?.settings?.show_paisa ? 0 : dp;
    const max = tenant?.settings?.show_paisa ? Math.max(dp, 2) : dp;
    return (value) => money(value, symbol, min, max);
}

export function money(value, symbol = '$', dp = 2, maxDp = dp) {
    const n = Number(value || 0);
    const sign = n < 0 ? '-' : '';
    const sep = symbol.length > 1 ? ' ' : '';
    return `${sign}${symbol}${sep}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: maxDp })}`;
}

/** Grams with jeweller precision. */
export function grams(value, dp = 3) {
    const n = Number(value || 0);
    return `${n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })} g`;
}

/** Split grams into tola / masha / ratti (display only; the server keeps exact grams). */
export function tmr(value, units) {
    const t = Number(units?.tola ?? 11.6638);
    const m = Number(units?.masha ?? 0.972);
    const r = Number(units?.ratti ?? 0.1215);
    let g = Number(value || 0);
    const tola = Math.floor(g / t + 1e-9);
    g -= tola * t;
    const masha = Math.floor(g / m + 1e-9);
    g -= masha * m;
    const ratti = g / r;
    return `${tola}T ${masha}M ${ratti.toFixed(1)}R`;
}

export function inTola(value, units) {
    return (Number(value || 0) / Number(units?.tola ?? 11.6638)).toFixed(4);
}

export function qty(value) {
    const n = Number(value || 0);
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function date(value) {
    if (!value) return '';
    const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function dateTime(value) {
    if (!value) return '';
    return new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function usePermissions() {
    const { auth } = usePage().props;
    const list = auth?.permissions ?? [];
    return (perm) => list.includes(perm);
}

export const label = (s) => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');

import { usePage } from '@inertiajs/react';

export function useCurrency() {
    const { tenant } = usePage().props;
    const symbol = tenant?.settings?.currency_symbol ?? '$';
    return (value) => money(value, symbol);
}

export function money(value, symbol = '$') {
    const n = Number(value || 0);
    const sign = n < 0 ? '-' : '';
    return `${sign}${symbol}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

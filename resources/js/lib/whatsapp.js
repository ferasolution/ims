import { money } from '@/lib/format';

/** 0300-1234567 -> 923001234567 (country code from store settings). */
export function waNumber(phone, country = '92') {
    let d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0')) d = country + d.slice(1);
    return d;
}

export function waLink(phone, text, country = '92') {
    const n = waNumber(phone, country);
    return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function saleMessage(sale, tenant) {
    const sym = tenant?.settings?.currency_symbol ?? 'Rs';
    const dp = Number(tenant?.settings?.currency_decimals ?? 0);
    const m = (v) => money(v, sym, dp);
    const lines = (sale.items || []).map((i) => {
        const name = [i.product?.name, i.product?.potency].filter(Boolean).join(' ');
        const q = i.sale_mode === 'loose' ? `${Number(i.loose_qty)} ${i.loose_unit}` : `x${Number(i.quantity)}`;
        return `- ${name} ${q}: ${m(i.subtotal)}`;
    });
    const due = Number(sale.grand_total) - Number(sale.paid_amount);
    return [
        `*${tenant?.name}*`,
        `Bill ${sale.invoice_no}`,
        sale.customer?.name ? `Customer: ${sale.customer.name}` : null,
        '',
        ...lines,
        '',
        Number(sale.discount) > 0 ? `Discount: -${m(sale.discount)}` : null,
        `*Total: ${m(sale.grand_total)}*`,
        `Paid: ${m(sale.paid_amount)}`,
        due > 0.001 ? `*Balance due: ${m(due)}*` : null,
        '',
        tenant?.settings?.receipt_footer || 'Thank you!',
    ].filter((x) => x !== null).join('\n');
}

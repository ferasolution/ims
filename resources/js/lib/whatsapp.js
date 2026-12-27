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

const longDate = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Sent after checkout: notes, prescription, later medicines and next check-up. */
export function visitMessage(visit, tenant) {
    const sym = tenant?.settings?.currency_symbol ?? 'Rs';
    const dp = Number(tenant?.settings?.currency_decimals ?? 0);
    const m = (v) => money(v, sym, dp);
    const items = (visit.sale?.items || []).map((i) => `- ${[i.product?.name, i.product?.potency].filter(Boolean).join(' ')} ${i.sale_mode === 'loose' ? `${Number(i.loose_qty)} ${i.loose_unit}` : `x${Number(i.quantity)}`}`);
    return [
        `*${tenant?.name}*`,
        `Patient: ${visit.patient_name}`,
        visit.doctor ? `Doctor: ${visit.doctor.name}` : null,
        `Slip ${visit.visit_no}`,
        visit.complaint ? `\n*Symptoms:* ${visit.complaint}` : null,
        visit.doctor_notes ? `*Doctor's notes:* ${visit.doctor_notes}` : null,
        items.length || visit.med_tablets || visit.med_syrup_ml ? `\n*Medicines given:*\n${[...items, visit.med_tablets ? `- Tablets: ${visit.med_tablets} g` : null, visit.med_syrup_ml ? `- Drops / liquid: ${visit.med_syrup_ml} ML` : null].filter(Boolean).join('\n')}` : null,
        visit.prescription ? `\n*How to take:*\n${visit.prescription}` : null,
        visit.advice ? `\n*Medicines for later:*\n${visit.advice}` : null,
        visit.follow_up_date ? `\n*Next check-up:* ${longDate(visit.follow_up_date)}` : null,
        `\nBill total: ${m(visit.total)} (paid)`,
        tenant?.settings?.receipt_footer || null,
    ].filter(Boolean).join('\n');
}

/** Follow-up reminder before the next check-up. */
export function reminderMessage(visit, tenant) {
    return [
        `Assalam o Alaikum ${visit.patient_name},`,
        '',
        `Yeh *${tenant?.name}* ki taraf se yaad dehani hai. Aap ka dobara check-up${visit.doctor ? ` ${visit.doctor.name} ke sath` : ''} *${longDate(visit.follow_up_date)}* ko hai.`,
        'Apni purani parchi (slip) sath le kar aayen.',
        '',
        'JazakAllah.',
    ].join('\n');
}

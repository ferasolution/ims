import { Fragment } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { money, qty, dateTime, label } from '@/lib/format';

const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
const under1000 = (n) => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ''}`;
    return [h ? `${ONES[h]} HUNDRED` : '', rest].filter(Boolean).join(' ');
};
/** 17985 -> "SEVENTEEN THOUSAND NINE HUNDRED EIGHTY FIVE ONLY" */
export function amountInWords(value) {
    let n = Math.round(Math.abs(Number(value) || 0));
    if (n === 0) return 'ZERO ONLY';
    const parts = [];
    [[1e9, 'BILLION'], [1e6, 'MILLION'], [1e3, 'THOUSAND']].forEach(([d, w]) => {
        if (n >= d) {
            parts.push(`${under1000(Math.floor(n / d))} ${w}`);
            n %= d;
        }
    });
    if (n) parts.push(under1000(n));
    return `${parts.join(' ')} ONLY`;
}

const two = (d) => String(d).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Pharmacy bill in the shop's own counter format (party, codes, Dis%, overall balance, amount in words, terms). */
function PharmacyReceipt({ sale, tenant }) {
    const dp = Number(tenant?.settings?.currency_decimals ?? 0);
    const paisa = !!tenant?.settings?.show_paisa;
    const n = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: paisa ? 0 : dp, maximumFractionDigits: paisa ? Math.max(dp, 2) : dp });
    const d = new Date(sale.sale_date);
    const date = `${two(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
    const time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
    const items = sale.items || [];
    const totalQty = items.reduce((a, it) => a + Number(it.sale_mode === 'loose' ? 1 : it.quantity), 0);
    const billBalance = Math.max(0, Number(sale.grand_total) - Number(sale.paid_amount));
    const overall = sale.customer && Number(sale.customer_balance) > 0.009 ? n(sale.customer_balance) : 'NIL';
    const terms = String(tenant?.settings?.receipt_terms || '').split('\n').map((t) => t.trim()).filter(Boolean);
    const party = sale.customer?.name || 'Walk-in customer';
    const user = sale.user?.name || '';
    const code = (p) => (p?.sku || '').replace(/^[A-Z]+-0*/, '') || p?.sku;
    const Row = ({ l, v, b }) => <div className="flex justify-between gap-2"><span>{l}</span><span className={b ? 'font-bold' : ''}>{v}</span></div>;

    return (
        <div className="receipt mx-auto w-[272px] bg-white px-1 py-2 font-sans text-[11px] leading-snug text-black">
            <div className="flex items-center justify-center gap-2">
                {tenant?.logo && <img src={tenant.logo} alt="" className="h-10 w-10 object-contain" />}
                <div className="text-[16px] font-bold tracking-wide uppercase">{tenant?.name}</div>
            </div>
            <div className="mt-0.5 text-center text-[10px] uppercase">{[sale.branch?.address || tenant?.address, sale.branch?.phone || tenant?.phone].filter(Boolean).join(' ')}</div>
            {tenant?.settings?.tagline && <div className="text-center text-[10px] italic">{tenant.settings.tagline}</div>}
            <div className="my-1.5 border-t border-black" />
            <div className="flex justify-between"><span>Date : {date}</span><span>Time : {time}</span></div>
            <div>Bill No : <b className="text-[13px]">{sale.invoice_no}</b></div>
            <div>Salesman / Cashier : {user}</div>
            <div className="mt-1">Party : <b className="uppercase">{party}</b></div>
            {sale.customer && (
                <>
                    {sale.customer.code && <div>Customer Code : {sale.customer.code}</div>}
                    <div>Customer : <span className="uppercase">{sale.customer.name}</span></div>
                    {sale.customer.phone && <div>Mobile No. : {sale.customer.phone}</div>}
                    {sale.customer.address && <div>Address : <span className="uppercase">{sale.customer.address}</span></div>}
                </>
            )}
            {/* name on its own line, numbers below: nothing runs past the 72mm print width */}
            <table className="mt-2 w-full table-fixed border-collapse text-[11px] text-black">
                <colgroup><col className="w-[16%]" /><col className="w-[12%]" /><col className="w-[20%]" /><col className="w-[17%]" /><col className="w-[35%]" /></colgroup>
                <thead>
                    <tr className="border-t border-black text-left"><th colSpan={5} className="pt-0.5 font-semibold">S# Product</th></tr>
                    <tr className="border-b border-black">
                        <th className="pb-0.5 text-left font-semibold">Code</th><th className="text-right font-semibold">Qty</th><th className="text-right font-semibold">Rate</th>
                        <th className="text-right font-semibold">Dis%</th><th className="text-right font-semibold">Amount</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((it, i) => (
                        <Fragment key={it.id}>
                            <tr><td colSpan={5} className="pt-1 font-semibold break-words">{i + 1}. {it.product?.name}{it.product?.potency ? ` ${it.product.potency}` : ''}{it.sale_mode === 'loose' ? ` (loose ${qty(it.loose_qty)}${it.loose_unit || ''})` : ''}</td></tr>
                            <tr className="border-b border-dotted border-slate-400 align-top">
                                <td className="pb-0.5">{code(it.product)}</td>
                                <td className="text-right">{it.sale_mode === 'loose' ? qty(it.loose_qty) : qty(it.quantity)}</td>
                                <td className="text-right">{n(it.unit_price)}</td>
                                <td className="text-right">{Number(it.discount_percent || 0).toFixed(1)}</td>
                                <td className="text-right font-semibold">{n(it.subtotal)}</td>
                            </tr>
                        </Fragment>
                    ))}
                </tbody>
            </table>
            <div className="mt-1 border-t border-black pt-1">
                <div className="flex items-baseline justify-between">
                    <span>Total Items : {items.length}</span>
                    <span>Total : {qty(totalQty)}</span>
                    <span className="border-b-2 border-black text-[15px] font-bold">{n(Number(sale.subtotal) + Number(sale.tax_total))}</span>
                </div>
                <div className="mt-1 ml-auto w-[85%] space-y-0.5">
                    {Number(sale.discount) > 0 && <Row l="Bill Discount :" v={`-${n(sale.discount)}`} />}
                    {Number(sale.tax_total) > 0 && <Row l="Sales Tax :" v={n(sale.tax_total)} />}
                    <div className="flex justify-between border-b-2 border-double border-black pb-0.5"><span className="font-semibold">Total Receivable :</span><span className="text-[15px] font-bold">{n(sale.grand_total)}</span></div>
                    <Row l={`Paid (${label(sale.payment_method)}) :`} v={n(Number(sale.paid_amount) + Number(sale.change_amount || 0))} />
                    {Number(sale.change_amount) > 0 && <Row l="Change :" v={n(sale.change_amount)} />}
                    <Row l="Bill Balance :" v={billBalance > 0.009 ? n(billBalance) : 'NIL'} />
                    <Row l={<b>Overall Balance :</b>} v={overall} b />
                </div>
                <div className="mt-1 font-semibold">{amountInWords(sale.grand_total)}</div>
            </div>
            {terms.length > 0 && (
                <div className="mt-1.5 border-t border-black pt-1">
                    <div className="font-semibold">TERMS & CONDITIONS:</div>
                    {terms.map((t, i) => <div key={i}>{i + 1}. {t}</div>)}
                </div>
            )}
            {tenant?.settings?.receipt_footer && <div className="mt-1 text-center">{tenant.settings.receipt_footer}</div>}
            <div className="mt-1 text-center text-[9px]">Comp. by Fera Solution (www.ferasolution.com)</div>
        </div>
    );
}

/** 80mm thermal-style receipt. */
export default function Receipt({ sale, tenant }) {
    const sym = tenant?.settings?.currency_symbol ?? '$';
    const m = (v) => money(v, sym, Number(tenant?.settings?.currency_decimals ?? 2));
    const pharmacy = tenant?.business_type === 'pharmacy';
    if (pharmacy) return <PharmacyReceipt sale={sale} tenant={tenant} />;
    return (
        <div className="receipt mx-auto w-[300px] bg-white p-4 font-mono text-[12px] leading-snug text-slate-900">
            <div className="text-center">
                {tenant?.logo && <img src={tenant.logo} alt="" className="mx-auto mb-1 h-16 object-contain" />}
                <div className="text-[15px] font-bold">{tenant?.name}</div>
                {tenant?.settings?.tagline && <div className="text-[11px] italic">{tenant.settings.tagline}</div>}
                {!pharmacy && <div>{sale.branch?.name}</div>}
                {sale.branch?.address && <div>{sale.branch.address}</div>}
                {sale.branch?.phone && <div>Tel: {sale.branch.phone}</div>}
            </div>
            <div className="my-2 border-t border-dashed border-slate-400" />
            <div className="flex justify-between"><span>Receipt</span><span className="font-bold">{sale.invoice_no}</span></div>
            <div className="flex justify-between"><span>Date</span><span>{dateTime(sale.sale_date)}</span></div>
            <div className="flex justify-between"><span>Cashier</span><span>{sale.user?.name}</span></div>
            {sale.customer && <div className="flex justify-between"><span>Customer</span><span>{sale.customer.name}</span></div>}
            <div className="my-2 border-t border-dashed border-slate-400" />
            {sale.items.map((it) => (
                <div key={it.id} className="mb-1">
                    <div>{it.product?.name}{it.product?.potency ? ` ${it.product.potency}` : ''}{it.batch_info?.[0]?.batch_no && pharmacy ? <span className="text-[10px] text-slate-500"> B:{it.batch_info[0].batch_no}</span> : null}</div>
                    <div className="flex justify-between pl-2 text-slate-700">
                        <span>
                            {it.sale_mode === 'loose' ? `${qty(it.loose_qty)} ${it.loose_unit || ''}` : qty(it.quantity)} x {m(it.unit_price)}
                            {Number(it.tax_rate) > 0 ? ' T' : ''}
                        </span>
                        <span>{m(it.subtotal)}</span>
                    </div>
                    {Number(it.discount_percent) > 0 && (
                        <div className="flex justify-between pl-2 text-[11px] text-slate-600"><span>Discount {Number(it.discount_percent)}%</span><span>-{m(it.discount_amount)}</span></div>
                    )}
                </div>
            ))}
            <div className="my-2 border-t border-dashed border-slate-400" />
            <div className="flex justify-between"><span>Subtotal</span><span>{m(sale.subtotal)}</span></div>
            {Number(sale.discount) > 0 && <div className="flex justify-between"><span>Discount</span><span>-{m(sale.discount)}</span></div>}
            {(!pharmacy || Number(sale.tax_total) > 0) && <div className="flex justify-between"><span>Sales tax</span><span>{m(sale.tax_total)}</span></div>}
            <div className="mt-1 flex justify-between text-[15px] font-bold"><span>TOTAL</span><span>{m(sale.grand_total)}</span></div>
            <div className="my-2 border-t border-dashed border-slate-400" />
            <div className="flex justify-between"><span>Paid ({label(sale.payment_method)})</span><span>{m(Number(sale.paid_amount) + Number(sale.change_amount || 0))}</span></div>
            {Number(sale.change_amount) > 0 && <div className="flex justify-between font-bold"><span>Change</span><span>{m(sale.change_amount)}</span></div>}
            {Number(sale.grand_total) - Number(sale.paid_amount) > 0.001 && (
                <div className="flex justify-between font-bold"><span>Balance due</span><span>{m(Number(sale.grand_total) - Number(sale.paid_amount))}</span></div>
            )}
            {pharmacy && (
                <>
                    <div className="my-2 border-t border-dashed border-slate-400" />
                    <div className="flex justify-between font-bold">
                        <span>Customer net balance</span>
                        <span>{sale.customer && Number(sale.customer_balance) > 0.009 ? m(sale.customer_balance) : 'NIL'}</span>
                    </div>
                </>
            )}
            <div className="my-3 flex justify-center">
                <QRCodeSVG value={`${sale.invoice_no}|${sale.grand_total}`} size={72} />
            </div>
            <div className="text-center">{tenant?.settings?.receipt_footer}</div>
            <div className="mt-1 text-center text-[10px] text-slate-500">T = taxable item · Powered by Fera StockPro</div>
        </div>
    );
}

export function printReceipt() {
    printNode('.receipt');
}

/** Prints one element on its own 80mm page (thermal printer), not the whole screen. */
export function printNode(selector) {
    const node = document.querySelector(selector);
    if (!node) return;
    const w = window.open('', 'receipt', 'width=380,height=640');
    const css = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((n) => n.outerHTML).join('');
    w.document.write(`<html><head><title>Receipt</title>${css}<style>@page{size:80mm auto;margin:0}body{margin:0;background:#fff}</style></head><body>${node.outerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => {
        w.print();
        w.close();
    }, 400);
}

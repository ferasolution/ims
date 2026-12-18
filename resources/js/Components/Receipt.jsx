import { QRCodeSVG } from 'qrcode.react';
import { money, qty, dateTime, label } from '@/lib/format';

/** 80mm thermal-style receipt. */
export default function Receipt({ sale, tenant }) {
    const sym = tenant?.settings?.currency_symbol ?? '$';
    const m = (v) => money(v, sym, Number(tenant?.settings?.currency_decimals ?? 2));
    const pharmacy = tenant?.business_type === 'pharmacy';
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
    const node = document.querySelector('.receipt');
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

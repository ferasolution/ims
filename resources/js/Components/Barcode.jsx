import JsBarcode from 'jsbarcode';
import { useEffect, useRef } from 'react';

export default function Barcode({ value, format = 'CODE128', height = 50, width = 1.6, fontSize = 13, displayValue = true, className }) {
    const ref = useRef(null);
    useEffect(() => {
        if (!ref.current || !value) return;
        const fmt = { EAN13: 'EAN13', UPC: 'UPC', CODE39: 'CODE39' }[format] ?? 'CODE128';
        try {
            JsBarcode(ref.current, value, { format: fmt, height, width, fontSize, displayValue, margin: 4 });
        } catch {
            JsBarcode(ref.current, value, { format: 'CODE128', height, width, fontSize, displayValue, margin: 4 });
        }
    }, [value, format, height, width, fontSize, displayValue]);
    return <svg ref={ref} className={className} />;
}

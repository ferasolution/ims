import axios from 'axios';
import { Search, PackageSearch } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ScanButton, ScannerModal } from '@/Components/Scanner';
import { useCurrency, qty } from '@/lib/format';

/**
 * Search products by name / SKU / barcode, or scan. Enter with an exact barcode adds instantly.
 */
export default function ProductPicker({ onSelect, branchId, priceField = 'price', placeholder = 'Search product name, SKU or scan barcode...' }) {
    const [term, setTerm] = useState('');
    const [results, setResults] = useState([]);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [scan, setScan] = useState(false);
    const fmt = useCurrency();
    const inputRef = useRef(null);

    const fetch = async (q) => {
        const { data } = await axios.get(route('products.search'), { params: { q, branch_id: branchId } });
        return data.products;
    };

    useEffect(() => {
        if (!term.trim()) {
            setResults([]);
            return;
        }
        const t = setTimeout(async () => {
            setResults(await fetch(term));
            setActive(0);
            setOpen(true);
        }, 200);
        return () => clearTimeout(t);
    }, [term, branchId]);

    const choose = (p) => {
        onSelect(p);
        setTerm('');
        setResults([]);
        setOpen(false);
        inputRef.current?.focus();
    };

    const onKeyDown = async (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const code = term.trim();
            if (!code) return;
            const list = await fetch(code);
            const exact = list.find((p) => p.barcode === code || p.sku === code);
            if (exact) return choose(exact);
            if (results[active]) choose(results[active]);
        }
    };

    const onScanned = async (code) => {
        const list = await fetch(code);
        const exact = list.find((p) => p.barcode === code || p.sku === code) ?? (list.length === 1 ? list[0] : null);
        if (exact) onSelect(exact);
        else setTerm(code);
    };

    return (
        <div className="flex gap-2">
            <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                    ref={inputRef}
                    className="input pl-9"
                    value={term}
                    placeholder={placeholder}
                    onChange={(e) => setTerm(e.target.value)}
                    onKeyDown={onKeyDown}
                    onFocus={() => results.length && setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                />
                {open && term && (
                    <div className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        {results.length === 0 && (
                            <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                                <PackageSearch className="h-4 w-4" /> No products found
                            </div>
                        )}
                        {results.map((p, i) => (
                            <button
                                type="button"
                                key={p.id}
                                onMouseDown={() => choose(p)}
                                className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm ${i === active ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
                            >
                                <div className="min-w-0">
                                    <div className="truncate font-medium text-slate-800">{p.name}</div>
                                    <div className="text-xs text-slate-500">
                                        {p.sku} {p.barcode && p.barcode !== p.sku ? `· ${p.barcode}` : ''}
                                    </div>
                                </div>
                                <div className="text-right text-xs whitespace-nowrap">
                                    <div className="font-semibold text-slate-700">{fmt(p[priceField])}</div>
                                    <div className={Number(p.stock) > 0 ? 'text-emerald-600' : 'text-rose-600'}>{qty(p.stock)} in stock</div>
                                </div>
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <ScanButton onClick={() => setScan(true)} />
            <ScannerModal open={scan} onClose={() => setScan(false)} onDetected={onScanned} />
        </div>
    );
}

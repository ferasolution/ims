import { Printer, Search, Plus, Trash2, Loader2, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import AppLayout from '@/Layouts/AppLayout';
import Barcode from '@/Components/Barcode';
import { Button, Card, Input, PageHeader, Select, Table } from '@/Components/ui';
import { money, qty } from '@/lib/format';

const clampCopies = (v) => Math.min(500, Math.max(1, parseInt(v, 10) || 1));

export default function Labels({ products }) {
    const { tenant } = usePage().props;
    const [size, setSize] = useState('medium');
    const [showPrice, setShowPrice] = useState(true);
    const [showName, setShowName] = useState(true);
    const [defaultCopies, setDefaultCopies] = useState(10);
    const [term, setTerm] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [rowCopies, setRowCopies] = useState({});
    const [list, setList] = useState(products.map((p) => ({ ...p, copies: 1 })));
    const [printing, setPrinting] = useState(null); // one-click print of a single barcode
    const searchRef = useRef(null);

    const dims = { small: 'w-[38mm]', medium: 'w-[50mm]', large: 'w-[64mm]' }[size];
    const barH = { small: 30, medium: 40, large: 55 }[size];
    const sym = tenant.settings.currency_symbol;
    const dp = Number(tenant.settings.currency_decimals ?? 2);

    useEffect(() => {
        const t = term.trim();
        if (!t) {
            setResults([]);
            return undefined;
        }
        setLoading(true);
        const id = setTimeout(async () => {
            try {
                const { data } = await axios.get(route('products.search'), { params: { q: t, limit: 30 } });
                setResults(data.products);
            } finally {
                setLoading(false);
            }
        }, 250);
        return () => clearTimeout(id);
    }, [term]);

    const copiesFor = (p) => clampCopies(rowCopies[p.id] ?? defaultCopies);

    const addToList = (p) => {
        setList((l) => {
            const found = l.find((x) => x.id === p.id);
            if (found) return l.map((x) => (x.id === p.id ? { ...x, copies: clampCopies(x.copies + copiesFor(p)) } : x));
            return [...l, { ...p, copies: copiesFor(p) }];
        });
    };

    const printOne = (p) => {
        flushSync(() => setPrinting({ ...p, copies: copiesFor(p) }));
        window.print();
        setPrinting(null);
    };

    const printList = () => {
        flushSync(() => setPrinting(null));
        window.print();
    };

    // Enter on an exact barcode / scanner input prints that barcode straight away
    const onKey = (e) => {
        if (e.key !== 'Enter') return;
        const exact = results.find((r) => r.barcode === term.trim() || r.sku === term.trim());
        if (exact) printOne(exact);
    };

    const toPrint = printing ? [printing] : list;
    const labels = toPrint.flatMap((p) => Array.from({ length: clampCopies(p.copies) }, (_, i) => ({ ...p, key: `${p.id}-${i}` })));

    return (
        <AppLayout title="Barcode labels">
            <div className="no-print">
                <PageHeader
                    title="Barcode labels"
                    subtitle="Search any item by name or barcode. Print one barcode many times with one click, or build a list."
                    back={route('products.index')}
                    actions={<Button icon={Printer} onClick={printList} disabled={!list.length}>Print list ({list.reduce((a, p) => a + clampCopies(p.copies), 0)})</Button>}
                />
                <Card className="mb-6">
                    <div className="grid gap-4 sm:grid-cols-4">
                        <Input label="Default copies" type="number" min="1" max="500" value={defaultCopies} onChange={(e) => setDefaultCopies(e.target.value)} />
                        <Select label="Label size" value={size} onChange={(e) => setSize(e.target.value)} options={[{ value: 'small', label: 'Small 38mm' }, { value: 'medium', label: 'Medium 50mm' }, { value: 'large', label: 'Large 64mm' }]} />
                        <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Show name</label>
                        <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> Show price</label>
                    </div>
                </Card>

                <div className="mb-6 grid gap-6 xl:grid-cols-5">
                    <Card title={<span className="flex items-center gap-2"><ScanLine className="h-4 w-4" /> Find item</span>} padded={false} className="xl:col-span-3">
                        <div className="border-b border-slate-100 p-4">
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                                <input ref={searchRef} autoFocus className="input pl-9" placeholder="Type item name or scan / type barcode" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={onKey} />
                                {loading && <Loader2 className="absolute top-2.5 right-3 h-4 w-4 animate-spin text-slate-400" />}
                            </div>
                            <p className="mt-1.5 text-xs text-slate-500">Scanning an exact barcode and pressing Enter prints it at once with the default copies.</p>
                        </div>
                        {results.length > 0 ? (
                            <Table>
                                <thead className="bg-slate-50/70"><tr><th className="th">Item</th><th className="th">Barcode</th><th className="th text-right">Stock</th><th className="th w-24">Copies</th><th className="th" /></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {results.map((p) => (
                                        <tr key={p.id}>
                                            <td className="td"><div className="max-w-xs truncate font-medium">{p.name}</div><div className="text-xs text-slate-500">{money(p.price, sym, dp)}</div></td>
                                            <td className="td font-mono text-xs">{p.barcode || p.sku}</td>
                                            <td className="td text-right">{qty(p.stock)}</td>
                                            <td className="td"><input className="input !py-1 text-center" type="number" min="1" max="500" value={rowCopies[p.id] ?? defaultCopies} onChange={(e) => setRowCopies((c) => ({ ...c, [p.id]: e.target.value }))} /></td>
                                            <td className="td text-right whitespace-nowrap">
                                                <Button size="sm" icon={Printer} onClick={() => printOne(p)}>Print {copiesFor(p)}</Button>
                                                <Button size="sm" variant="ghost" icon={Plus} onClick={() => addToList(p)}>List</Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        ) : (
                            <p className="px-5 py-6 text-sm text-slate-500">{term.trim() && !loading ? 'No item matches.' : 'Search to see items.'}</p>
                        )}
                    </Card>

                    <Card title={`Print list (${list.length})`} padded={false} className="xl:col-span-2">
                        {list.length ? (
                            <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
                                {list.map((p) => (
                                    <li key={p.id} className="flex items-center gap-2 px-4 py-2">
                                        <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{p.name}</div><div className="font-mono text-xs text-slate-500">{p.barcode || p.sku}</div></div>
                                        <input className="input w-20 !py-1 text-center" type="number" min="1" max="500" value={p.copies} onChange={(e) => setList((l) => l.map((x) => (x.id === p.id ? { ...x, copies: e.target.value } : x)))} />
                                        <button className="text-slate-300 hover:text-rose-500" onClick={() => setList((l) => l.filter((x) => x.id !== p.id))}><Trash2 className="h-4 w-4" /></button>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="px-5 py-6 text-sm text-slate-500">Add items with “List” to print several barcodes together.</p>}
                        {list.length > 0 && <div className="border-t border-slate-100 p-3 text-right"><button className="text-xs text-slate-500 hover:text-rose-600" onClick={() => setList([])}>Clear list</button></div>}
                    </Card>
                </div>
                {labels.length > 0 && <h3 className="mb-2 text-sm font-semibold text-slate-600">Preview</h3>}
            </div>
            <div className="print-area flex flex-wrap gap-2 rounded-xl bg-white p-4">
                {labels.map((p) => (
                    <div key={p.key} className={`${dims} break-inside-avoid rounded border border-slate-300 p-1.5 text-center`}>
                        {showName && <div className="truncate text-[10px] font-semibold">{p.name}</div>}
                        <Barcode value={p.barcode || p.sku} format={p.barcode_type || 'CODE128'} height={barH} width={size === 'small' ? 1.1 : 1.4} fontSize={10} className="mx-auto max-w-full" />
                        {showPrice && <div className="text-sm font-bold">{money(p.price, sym, dp)}</div>}
                    </div>
                ))}
            </div>
        </AppLayout>
    );
}

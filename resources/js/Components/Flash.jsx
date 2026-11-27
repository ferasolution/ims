import { usePage } from '@inertiajs/react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function Flash() {
    const { flash, errors } = usePage().props;
    const [items, setItems] = useState([]);

    useEffect(() => {
        const next = [];
        if (flash?.success) next.push({ id: Date.now() + 's', type: 'success', text: flash.success });
        if (flash?.error) next.push({ id: Date.now() + 'e', type: 'error', text: flash.error });
        const errs = Object.values(errors || {});
        if (errs.length && !flash?.error) next.push({ id: Date.now() + 'v', type: 'error', text: errs.length === 1 ? errs[0] : `Please fix ${errs.length} highlighted fields.` });
        if (next.length) {
            setItems(next);
            const t = setTimeout(() => setItems([]), 5000);
            return () => clearTimeout(t);
        }
    }, [flash, errors]);

    if (!items.length) return null;
    return (
        <div className="no-print fixed top-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
            {items.map((i) => (
                <div
                    key={i.id}
                    className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
                        i.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                >
                    {i.type === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
                    <span className="flex-1">{i.text}</span>
                    <button onClick={() => setItems((all) => all.filter((x) => x.id !== i.id))}>
                        <X className="h-4 w-4 opacity-60" />
                    </button>
                </div>
            ))}
        </div>
    );
}

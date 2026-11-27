import { Link, usePage } from '@inertiajs/react';
import { TrendingUp } from 'lucide-react';
import { dateTime, useCurrency } from '@/lib/format';

/** Today's gold & silver rates per tola, shown on jewellery screens. */
export default function RateStrip({ compact = false }) {
    const { tenant } = usePage().props;
    const fmt = useCurrency();
    const r = tenant?.rates;
    if (!r) return null;
    if (!r.id) {
        return (
            <Link href={route('jw.rates.index')} className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 ring-1 ring-amber-200">
                <TrendingUp className="h-4 w-4" /> Enter today's gold rate to start billing
            </Link>
        );
    }
    const keys = compact ? ['24K', '22K', '21K'] : ['24K', '22K', '21K', '18K'];
    return (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-2 text-sm ring-1 ring-amber-200">
            <span className="flex items-center gap-1.5 font-semibold text-amber-800"><TrendingUp className="h-4 w-4" /> Rate / tola</span>
            {keys.map((k) => (
                <span key={k} className="text-slate-700">
                    <span className="font-semibold text-amber-900">{k}</span> {fmt(r.tola[k]?.sell)}
                </span>
            ))}
            <span className="text-slate-700"><span className="font-semibold text-slate-500">Silver</span> {fmt(r.tola.silver?.sell)}</span>
            {!compact && <span className="text-xs text-slate-500">updated {dateTime(r.effective_at)}</span>}
        </div>
    );
}

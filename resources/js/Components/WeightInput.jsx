import { useEffect, useState } from 'react';
import { cx } from '@/Components/ui';

const LABEL = { g: 'g', mg: 'mg', tola: 'Tola', masha: 'Masha', ratti: 'Ratti', point: 'Point' };

/**
 * Weight entry in the unit the staff normally use. Value is sent as {value, unit} or, in T-M-R mode,
 * as {tola, masha, ratti}; the server converts to exact grams and keeps the original entry for audit.
 */
export default function WeightInput({ label, value, onChange, units, defaultUnit = 'g', error, hint, compact = false }) {
    const initialMode = value && typeof value === 'object' && 'tola' in value ? 'tmr' : 'single';
    const [mode, setMode] = useState(initialMode);
    const v = value && typeof value === 'object' ? value : { value: value ?? '', unit: defaultUnit };

    const factor = (u) => Number(units?.[u] ?? 1);
    const gramsNow = mode === 'tmr'
        ? ['tola', 'masha', 'ratti'].reduce((a, u) => a + Number(v[u] || 0) * factor(u), 0)
        : Number(v.value || 0) * factor(v.unit || 'g');

    useEffect(() => {
        if (mode === 'tmr' && !('tola' in v)) onChange({ tola: '', masha: '', ratti: '' });
        if (mode === 'single' && !('value' in v)) onChange({ value: gramsNow ? gramsNow.toFixed(4) : '', unit: 'g' });
    }, [mode]);

    return (
        <div>
            {label && (
                <div className="mb-1 flex items-center justify-between">
                    <label className="label !mb-0">{label}</label>
                    <button type="button" onClick={() => setMode(mode === 'tmr' ? 'single' : 'tmr')} className="text-[11px] font-semibold text-brand-600 hover:underline">
                        {mode === 'tmr' ? 'Single unit' : 'Tola-Masha-Ratti'}
                    </button>
                </div>
            )}
            {mode === 'tmr' ? (
                <div className="grid grid-cols-3 gap-1.5">
                    {['tola', 'masha', 'ratti'].map((u) => (
                        <div key={u} className="relative">
                            <input
                                className={cx('input pr-10', error && 'border-rose-400')}
                                inputMode="decimal"
                                value={v[u] ?? ''}
                                onChange={(e) => onChange({ ...v, [u]: e.target.value.replace(/[^0-9.]/g, '') })}
                                placeholder="0"
                            />
                            <span className="pointer-events-none absolute top-2 right-2 text-xs text-slate-400">{u[0].toUpperCase()}</span>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex">
                    <input
                        className={cx('input rounded-r-none', error && 'border-rose-400')}
                        inputMode="decimal"
                        value={v.value ?? ''}
                        onChange={(e) => onChange({ ...v, value: e.target.value.replace(/[^0-9.]/g, '') })}
                        placeholder="0.000"
                    />
                    <select
                        className="rounded-r-lg border border-l-0 border-slate-300 bg-slate-50 px-2 text-sm text-slate-700 focus:outline-none"
                        value={v.unit || 'g'}
                        onChange={(e) => onChange({ ...v, unit: e.target.value })}
                    >
                        {Object.keys(LABEL).map((u) => (
                            <option key={u} value={u}>{LABEL[u]}</option>
                        ))}
                    </select>
                </div>
            )}
            {!compact && gramsNow > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                    = {gramsNow.toFixed(4)} g · {(gramsNow / factor('tola')).toFixed(4)} tola · {(gramsNow / factor('ratti')).toFixed(2)} ratti
                </p>
            )}
            {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
            {error && <p className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
        </div>
    );
}

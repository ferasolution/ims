import { Link, router } from '@inertiajs/react';
import { X, Search, Inbox, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { label as labelize } from '@/lib/format';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const variants = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-xs',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100',
    soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
};
const sizes = { sm: 'px-2.5 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-3 text-base' };

export function Button({ variant = 'primary', size = 'md', href, className, loading, children, icon: Icon, ...props }) {
    const cls = cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
    );
    const content = (
        <>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
            {children}
        </>
    );
    if (href) {
        return (
            <Link href={href} className={cls} {...props}>
                {content}
            </Link>
        );
    }
    return (
        <button type="button" className={cls} disabled={loading || props.disabled} {...props}>
            {content}
        </button>
    );
}

export function Field({ label, error, hint, children, className }) {
    return (
        <div className={className}>
            {label && <label className="label">{label}</label>}
            {children}
            {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
            {error && <p className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
        </div>
    );
}

export function Input({ label, error, hint, className, ...props }) {
    return (
        <Field label={label} error={error} hint={hint} className={className}>
            <input className={cx('input', error && 'border-rose-400')} {...props} />
        </Field>
    );
}

export function Textarea({ label, error, className, ...props }) {
    return (
        <Field label={label} error={error} className={className}>
            <textarea className={cx('input', error && 'border-rose-400')} rows={3} {...props} />
        </Field>
    );
}

export function Select({ label, error, hint, className, options = [], placeholder, children, ...props }) {
    return (
        <Field label={label} error={error} hint={hint} className={className}>
            <select className={cx('input pr-8', error && 'border-rose-400')} {...props}>
                {placeholder !== undefined && <option value="">{placeholder}</option>}
                {options.map((o) => (
                    <option key={o.value} value={o.value}>
                        {o.label}
                    </option>
                ))}
                {children}
            </select>
        </Field>
    );
}

export function Toggle({ checked, onChange, label }) {
    return (
        <label className="inline-flex cursor-pointer items-center gap-3 select-none">
            <span
                onClick={() => onChange(!checked)}
                className={cx('relative inline-flex h-6 w-11 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-300')}
            >
                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-5.5' : 'left-0.5')} />
            </span>
            {label && <span className="text-sm text-slate-700">{label}</span>}
        </label>
    );
}

export function Card({ title, actions, children, className, padded = true }) {
    return (
        <div className={cx('card', className)}>
            {(title || actions) && (
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                    <h3 className="font-semibold text-slate-800">{title}</h3>
                    <div className="flex items-center gap-2">{actions}</div>
                </div>
            )}
            <div className={padded ? 'p-5' : ''}>{children}</div>
        </div>
    );
}

export function PageHeader({ title, subtitle, actions, back }) {
    return (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
                {back && (
                    <Link href={back} className="mb-1 inline-block text-xs font-medium text-brand-600 hover:underline">
                        &larr; Back
                    </Link>
                )}
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

const badgeColors = {
    gray: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    yellow: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    indigo: 'bg-brand-50 text-brand-700 ring-brand-600/20',
    purple: 'bg-violet-50 text-violet-700 ring-violet-600/20',
};

export function Badge({ color = 'gray', children, className }) {
    return (
        <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ring-transparent', badgeColors[color], className)}>
            {children}
        </span>
    );
}

const statusMap = {
    paid: 'green', partial: 'yellow', unpaid: 'red',
    received: 'green', ordered: 'blue', completed: 'green',
    partially_returned: 'yellow', returned: 'red',
    active: 'green', trial: 'blue', suspended: 'red',
    pos: 'indigo', invoice: 'purple',
};

export function StatusBadge({ status }) {
    return <Badge color={statusMap[status] ?? 'gray'}>{labelize(status)}</Badge>;
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === 'Escape' && onClose?.();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);
    if (!open) return null;
    const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 pt-[8vh] backdrop-blur-[2px]" onMouseDown={onClose}>
            <div className={cx('w-full rounded-2xl bg-white shadow-2xl', width)} onMouseDown={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                    <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
                    <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <div className="px-6 py-5">{children}</div>
                {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 rounded-b-2xl">{footer}</div>}
            </div>
        </div>
    );
}

export function ConfirmDelete({ url, label = 'Delete', message = 'This cannot be undone.', children, size = 'sm' }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    return (
        <>
            {children ? (
                <span onClick={() => setOpen(true)}>{children}</span>
            ) : (
                <Button variant="ghost" size={size} className="text-rose-600 hover:bg-rose-50" onClick={() => setOpen(true)}>
                    {label}
                </Button>
            )}
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title="Are you sure?"
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            loading={busy}
                            onClick={() => {
                                setBusy(true);
                                router.delete(url, { preserveScroll: true, onFinish: () => { setBusy(false); setOpen(false); } });
                            }}
                        >
                            {label}
                        </Button>
                    </>
                }
            >
                <p className="text-sm text-slate-600">{message}</p>
            </Modal>
        </>
    );
}

export function Pagination({ meta }) {
    if (!meta || !meta.links || meta.last_page <= 1) {
        return meta?.total !== undefined ? <p className="px-4 py-3 text-xs text-slate-500">{meta.total} record(s)</p> : null;
    }
    return (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row">
            <p className="text-xs text-slate-500">
                Showing {meta.from}-{meta.to} of {meta.total}
            </p>
            <div className="flex flex-wrap gap-1">
                {meta.links.map((l, i) => (
                    <Link
                        key={i}
                        href={l.url || '#'}
                        preserveScroll
                        preserveState
                        className={cx(
                            'min-w-8 rounded-md px-2.5 py-1 text-center text-xs font-medium',
                            l.active ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100',
                            !l.url && 'pointer-events-none opacity-40',
                        )}
                        dangerouslySetInnerHTML={{ __html: l.label }}
                    />
                ))}
            </div>
        </div>
    );
}

export function Empty({ title = 'Nothing here yet', text, action }) {
    return (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 rounded-full bg-slate-100 p-3">
                <Inbox className="h-6 w-6 text-slate-400" />
            </div>
            <p className="font-semibold text-slate-700">{title}</p>
            {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function StatCard({ label, value, icon: Icon, tone = 'indigo', hint }) {
    const tones = {
        indigo: 'bg-brand-50 text-brand-600',
        green: 'bg-emerald-50 text-emerald-600',
        amber: 'bg-amber-50 text-amber-600',
        rose: 'bg-rose-50 text-rose-600',
        sky: 'bg-sky-50 text-sky-600',
        violet: 'bg-violet-50 text-violet-600',
    };
    return (
        <div className="card p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
                    <p className="mt-2 truncate text-2xl font-bold text-slate-900">{value}</p>
                    {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
                </div>
                {Icon && (
                    <div className={cx('rounded-xl p-2.5', tones[tone])}>
                        <Icon className="h-5 w-5" />
                    </div>
                )}
            </div>
        </div>
    );
}

/** Debounced search box that updates the query string. */
export function SearchBox({ value = '', placeholder = 'Search...', params = {}, className }) {
    const [term, setTerm] = useState(value ?? '');
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const t = setTimeout(() => {
            router.get(window.location.pathname, { ...params, search: term || undefined }, { preserveState: true, replace: true });
        }, 350);
        return () => clearTimeout(t);
    }, [term]);
    return (
        <div className={cx('relative', className)}>
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" value={term} placeholder={placeholder} onChange={(e) => setTerm(e.target.value)} />
        </div>
    );
}

/** Applies a single filter change to the current URL. */
export function applyFilter(current, key, value) {
    const next = { ...current, [key]: value || undefined };
    delete next.page;
    router.get(window.location.pathname, next, { preserveState: true, replace: true });
}

export function Table({ children, className }) {
    return (
        <div className={cx('overflow-x-auto', className)}>
            <table className="min-w-full divide-y divide-slate-100">{children}</table>
        </div>
    );
}

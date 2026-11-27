export default function Logo({ className = 'h-9 w-9', light = false }) {
    return (
        <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 32 32" className={className}>
                <rect width="32" height="32" rx="9" fill="#4f46e5" />
                <path d="M9 11.5l7-4 7 4v9l-7 4-7-4z" fill="none" stroke="white" strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M9 11.5l7 4 7-4M16 15.5v9" stroke="white" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
            </svg>
            <div className="leading-tight">
                <div className={`text-[15px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
                    Fera <span className="text-brand-500">StockPro</span>
                </div>
                <div className={`text-[10px] font-medium tracking-wider uppercase ${light ? 'text-slate-400' : 'text-slate-500'}`}>Inventory &amp; POS</div>
            </div>
        </div>
    );
}

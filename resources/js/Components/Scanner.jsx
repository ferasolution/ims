import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '@/Components/ui';

/**
 * Camera barcode / QR scanner. USB / Bluetooth scanners work without this:
 * they type the code into the focused search box followed by Enter.
 */
export function ScannerModal({ open, onClose, onDetected }) {
    const [error, setError] = useState(null);
    const scannerRef = useRef(null);
    const lastRef = useRef({ code: null, at: 0 });

    useEffect(() => {
        if (!open) return;
        setError(null);
        const id = 'scanner-region';
        const scanner = new Html5Qrcode(id, {
            formatsToSupport: [
                Html5QrcodeSupportedFormats.EAN_13, Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A,
                Html5QrcodeSupportedFormats.UPC_E, Html5QrcodeSupportedFormats.CODE_128, Html5QrcodeSupportedFormats.CODE_39,
                Html5QrcodeSupportedFormats.QR_CODE,
            ],
            verbose: false,
        });
        scannerRef.current = scanner;
        scanner
            .start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 280, height: 160 } },
                (text) => {
                    const now = Date.now();
                    if (lastRef.current.code === text && now - lastRef.current.at < 1500) return;
                    lastRef.current = { code: text, at: now };
                    onDetected(text);
                },
                () => {},
            )
            .catch((e) => setError(String(e?.message || e || 'Camera not available. Allow camera access, or use a USB scanner.')));
        return () => {
            const s = scannerRef.current;
            if (s && s.isScanning) s.stop().then(() => s.clear()).catch(() => {});
        };
    }, [open]);

    return (
        <Modal open={open} onClose={onClose} title="Scan barcode or QR code" size="md">
            <div id="scanner-region" className="overflow-hidden rounded-xl bg-slate-900" style={{ minHeight: 260 }} />
            {error ? (
                <p className="mt-3 text-sm text-rose-600">{error}</p>
            ) : (
                <p className="mt-3 text-sm text-slate-500">Point the camera at the product barcode. Each scan adds the item. A USB scanner also works in the search box.</p>
            )}
            <div className="mt-4 flex justify-end">
                <Button variant="secondary" onClick={onClose}>
                    Done
                </Button>
            </div>
        </Modal>
    );
}

export function ScanButton({ onClick, className }) {
    return (
        <Button variant="secondary" onClick={onClick} className={className} title="Scan with camera">
            <Camera className="h-4 w-4" /> <span className="hidden sm:inline">Scan</span>
        </Button>
    );
}

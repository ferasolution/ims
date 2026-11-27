import { useForm } from '@inertiajs/react';
import { Button, Input, Modal, Select } from '@/Components/ui';
import { today, useCurrency } from '@/lib/format';

export default function PaymentModal({ open, onClose, action, due, methods }) {
    const money = useCurrency();
    const form = useForm({ amount: due > 0 ? due.toFixed(2) : '', method: methods[0].value, paid_on: today(), note: '' });
    return (
        <Modal open={open} onClose={onClose} title="Record payment" size="sm">
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(action, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    Balance due: <strong className="text-slate-900">{money(due)}</strong>
                </p>
                <Input label="Amount" type="number" step="0.01" value={form.data.amount} onChange={(e) => form.setData('amount', e.target.value)} error={form.errors.amount} />
                <div className="grid grid-cols-2 gap-3">
                    <Select label="Method" value={form.data.method} onChange={(e) => form.setData('method', e.target.value)} options={methods} />
                    <Input label="Date" type="date" value={form.data.paid_on} onChange={(e) => form.setData('paid_on', e.target.value)} error={form.errors.paid_on} />
                </div>
                <Input label="Note" value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} placeholder="Check #, reference..." />
                <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" loading={form.processing}>Save payment</Button>
                </div>
            </form>
        </Modal>
    );
}

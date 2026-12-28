import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Plus,
  Printer,
  ReceiptIndianRupee,
  RotateCcw,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { formatDate, formatINR } from '../lib/format';
import { exportTableToPDF } from '../lib/exportUtils';
import type { PaymentMethod } from '../types/domain';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const invoices = useAdSpaceStore((s) => s.invoices);
  const payments = useAdSpaceStore((s) => s.payments);
  const clients = useAdSpaceStore((s) => s.clients);
  const sites = useAdSpaceStore((s) => s.sites);
  const settings = useAdSpaceStore((s) => s.settings);

  const postInvoice = useAdSpaceStore((s) => s.postInvoice);
  const recordPayment = useAdSpaceStore((s) => s.recordPayment);
  const reverseOrVoidInvoice = useAdSpaceStore((s) => s.reverseOrVoidInvoice);
  const updateInvoiceExtras = useAdSpaceStore((s) => s.updateInvoiceExtras);

  const invoice = invoices.find((i) => i.id === id);
  const [payOpen, setPayOpen] = useState(false);
  const [revOpen, setRevOpen] = useState(false);
  const [revReason, setRevReason] = useState('');
  const [extraLabel, setExtraLabel] = useState('');
  const [extraAmt, setExtraAmt] = useState(0);
  const [payErr, setPayErr] = useState('');
  const [payForm, setPayForm] = useState({
    date: '2026-12-28',
    amount: invoice?.dueAmount ?? 0,
    method: 'NEFT/RTGS Demo' as PaymentMethod,
    referenceNote: '',
  });

  if (!invoice) {
    return (
      <EmptyState
        icon={<ReceiptIndianRupee className="h-6 w-6" />}
        title="Invoice not found"
        description="This invoice record does not exist in local storage."
        action={<Button onClick={() => navigate('/billing')}>Back to Billing</Button>}
      />
    );
  }

  const client = clients.find((c) => c.id === invoice.clientId);
  const site = sites.find((s) => s.id === invoice.siteId);
  const invPayments = payments.filter((p) => p.invoiceId === invoice.id);
  const canWrite = canPerform(activeRole, 'billing:write');
  const canReverse = canPerform(activeRole, 'billing:reverse');

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    setPayErr('');
    const res = recordPayment({
      invoiceId: invoice.id,
      date: payForm.date,
      amount: Number(payForm.amount),
      method: payForm.method,
      referenceNote: payForm.referenceNote,
    });
    if (!res.ok) {
      setPayErr(res.error || 'Could not record payment.');
      return;
    }
    setPayOpen(false);
  };

  const handleAddExtra = () => {
    if (!extraLabel.trim() || Number(extraAmt) <= 0) return;
    updateInvoiceExtras(invoice.id, [
      ...invoice.extras,
      { id: `ex-${Date.now()}`, label: extraLabel.trim(), amount: Number(extraAmt) },
    ]);
    setExtraLabel('');
    setExtraAmt(0);
  };

  const handlePDF = () => {
    const rows: Array<Array<string | number>> = [
      [`Media Space (${invoice.bookedDays} days × ${formatINR(invoice.ratePerDay, 'INR ')})`, formatINR(invoice.baseAmount, 'INR ')],
      ['Production / Mounting Charge', formatINR(invoice.productionCharge, 'INR ')],
      ...invoice.extras.map((ex) => [ex.label, formatINR(ex.amount, 'INR ')]),
      ['Discount', `-${formatINR(invoice.discount, 'INR ')}`],
      ['Subtotal', formatINR(invoice.subtotal, 'INR ')],
      [`Demo Tax (${invoice.taxPercent}%)`, formatINR(invoice.taxAmount, 'INR ')],
      ['Grand Total', formatINR(invoice.totalAmount, 'INR ')],
      ['Paid (Demo Entries)', formatINR(invoice.paidAmount, 'INR ')],
      ['Outstanding Due', formatINR(invoice.dueAmount, 'INR ')],
    ];
    exportTableToPDF(
      `Invoice ${invoice.refCode} (DEMO)`,
      `${client?.alias ?? 'Client'} — ${invoice.campaignName}`,
      ['Line Item', 'Amount'],
      rows,
      settings,
      `leo-adspace-${invoice.refCode}`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex items-center gap-2 text-xs text-slate-500">
        <Link to="/billing" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Billing & Ledger
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{invoice.refCode}</span>
      </div>

      <div className="no-print">
        <PageHeader
          title={`${invoice.refCode} — ${invoice.campaignName}`}
          subtitle={`${client?.alias ?? 'Client'} • Issued ${formatDate(invoice.issueDate, settings.rules.dateFormat)} • Due ${formatDate(invoice.dueDate, settings.rules.dateFormat)}`}
          badge={invoice.status}
          actions={
            <>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print Sheet
              </Button>
              <Button size="sm" variant="outline" onClick={handlePDF}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
              {canWrite && invoice.status === 'Draft' && (
                <Button size="sm" onClick={() => postInvoice(invoice.id)}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Post Invoice
                </Button>
              )}
              {canWrite &&
                (invoice.status === 'Posted' || invoice.status === 'Partially Paid' || invoice.status === 'Overdue') &&
                invoice.dueAmount > 0 && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setPayErr('');
                      setPayForm({ ...payForm, amount: invoice.dueAmount });
                      setPayOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Record Demo Payment
                  </Button>
                )}
              {canReverse && invoice.status !== 'Voided' && invoice.status !== 'Reversed' && (
                <Button size="sm" variant="danger" onClick={() => setRevOpen(true)}>
                  <RotateCcw className="h-3.5 w-3.5" /> {invoice.status === 'Draft' ? 'Void' : 'Reverse'}
                </Button>
              )}
            </>
          }
        />
      </div>

      {/* Printable Invoice Sheet */}
      <Card className="print-sheet p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div className="space-y-1">
            {settings.printShowLogo && (
              <img src="/legendaryone-logo.png" alt="Legendary One" className="mb-2 h-8 w-auto object-contain" />
            )}
            <div className="text-lg font-extrabold text-brand-700 dark:text-brand-300">LEO AdSpace</div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">{settings.companyName}</div>
            <div className="text-[11px] text-slate-500">{settings.addressLine}, {settings.cityState}</div>
            <div className="text-[11px] text-slate-500">{settings.gstLabelDemo} • {settings.phoneDemo}</div>
          </div>
          <div className="text-right space-y-1">
            <div className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">{invoice.refCode}</div>
            <StatusBadge status={invoice.status} />
            <div className="text-[11px] text-slate-500">Issue Date: {formatDate(invoice.issueDate, settings.rules.dateFormat)}</div>
            <div className="text-[11px] text-slate-500">Due Date: {formatDate(invoice.dueDate, settings.rules.dateFormat)}</div>
            <div className="text-[10px] font-semibold uppercase text-brand-600">Simulated Demo Record</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Bill To (Fictional Client Alias)</div>
            <div className="mt-1 font-bold text-slate-900 dark:text-white">{client?.alias ?? '—'}</div>
            <div className="text-slate-500">{client?.contactLabel} • {client?.city}</div>
            <div className="text-slate-500">{client?.emailDemo}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Campaign & Site Reference</div>
            <div className="mt-1 font-bold text-slate-900 dark:text-white">{invoice.campaignName}</div>
            <div className="text-slate-500">{site ? `${site.refCode} · ${site.title} (${site.dimensions})` : '—'}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Qty / Days</th>
                <th className="px-4 py-2.5 text-right">Rate</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="px-4 py-2.5 font-medium">Media Space Rental Snapshot</td>
                <td className="px-4 py-2.5 text-right">{invoice.bookedDays} days</td>
                <td className="px-4 py-2.5 text-right">{formatINR(invoice.ratePerDay, settings.rules.currencySymbol)}</td>
                <td className="px-4 py-2.5 text-right font-semibold">{formatINR(invoice.baseAmount, settings.rules.currencySymbol)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5">Production / Mounting Charge</td>
                <td className="px-4 py-2.5 text-right">1</td>
                <td className="px-4 py-2.5 text-right">—</td>
                <td className="px-4 py-2.5 text-right">{formatINR(invoice.productionCharge, settings.rules.currencySymbol)}</td>
              </tr>
              {invoice.extras.map((ex) => (
                <tr key={ex.id}>
                  <td className="px-4 py-2.5">{ex.label}</td>
                  <td className="px-4 py-2.5 text-right">1</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                  <td className="px-4 py-2.5 text-right">{formatINR(ex.amount, settings.rules.currencySymbol)}</td>
                </tr>
              ))}
              {invoice.discount > 0 && (
                <tr>
                  <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-400">Agreement Discount Snapshot</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                  <td className="px-4 py-2.5 text-right text-emerald-700 dark:text-emerald-400">−{formatINR(invoice.discount, settings.rules.currencySymbol)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-xs">
          <div className="flex w-64 justify-between"><span className="text-slate-500">Subtotal</span><span className="font-semibold">{formatINR(invoice.subtotal, settings.rules.currencySymbol)}</span></div>
          <div className="flex w-64 justify-between"><span className="text-slate-500">Demo Tax ({invoice.taxPercent}%)</span><span className="font-semibold">{formatINR(invoice.taxAmount, settings.rules.currencySymbol)}</span></div>
          <div className="flex w-64 justify-between border-t border-slate-200 pt-2 text-base font-extrabold dark:border-slate-700"><span>Total</span><span>{formatINR(invoice.totalAmount, settings.rules.currencySymbol)}</span></div>
          <div className="flex w-64 justify-between text-emerald-600 font-semibold"><span>Paid (Local Demo)</span><span>{formatINR(invoice.paidAmount, settings.rules.currencySymbol)}</span></div>
          <div className="flex w-64 justify-between text-rose-600 font-bold text-sm"><span>Due Balance</span><span>{formatINR(invoice.dueAmount, settings.rules.currencySymbol)}</span></div>
        </div>

        {invoice.reversalReason && (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
            <strong>{invoice.status} Reason:</strong> {invoice.reversalReason}
          </div>
        )}

        <div className="border-t border-slate-100 pt-4 text-[10px] text-slate-400 flex flex-wrap justify-between gap-2 dark:border-slate-800">
          <span>{settings.invoiceFooterNote}</span>
          <span className="font-semibold text-slate-500">Powered by Legendary One</span>
        </div>
      </Card>

      {/* Draft Extras Editor */}
      {canWrite && invoice.status === 'Draft' && (
        <Card className="no-print p-4">
          <div className="mb-2 text-xs font-bold text-slate-900 dark:text-white">Add Extra Charge Line (Draft Only)</div>
          <div className="flex flex-wrap gap-2">
            <input value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} placeholder="Label (e.g., Crane access fee)" className={`${inputCls} max-w-xs py-1.5 text-xs`} />
            <input type="number" min={0} value={extraAmt} onChange={(e) => setExtraAmt(Number(e.target.value))} placeholder="Amount" className={`${inputCls} w-32 py-1.5 text-xs`} />
            <Button size="sm" variant="outline" onClick={handleAddExtra}>Add Charge</Button>
          </div>
        </Card>
      )}

      {/* Payment Ledger */}
      <Card className="no-print overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recorded Local Payment Entries ({invPayments.length})</h2>
        </div>
        {invPayments.length === 0 ? (
          <div className="p-5 text-xs text-slate-500">No simulated payments recorded against this invoice yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-2.5">Payment Ref</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Method (Demo)</th>
                  <th className="px-4 py-2.5">Reference Note</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-brand-700 dark:text-brand-300">{p.refCode}</td>
                    <td className="px-4 py-2.5">{formatDate(p.date, settings.rules.dateFormat)}</td>
                    <td className="px-4 py-2.5">{p.method}</td>
                    <td className="px-4 py-2.5 text-slate-500">{p.referenceNote}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-600">{formatINR(p.amount, settings.rules.currencySymbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record Payment Modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Local Demo Payment" size="sm">
        <form onSubmit={handlePay} className="space-y-3">
          {payErr && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{payErr}</div>}
          <FieldLabel label="Date" required>
            <input type="date" required value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} className={inputCls} />
          </FieldLabel>
          <FieldLabel label={`Amount (${settings.rules.currencySymbol}) — Max ${formatINR(invoice.dueAmount, settings.rules.currencySymbol)}`} required>
            <input type="number" min={1} max={invoice.dueAmount} step="0.01" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} className={inputCls} />
          </FieldLabel>
          <FieldLabel label="Method (Simulated)">
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentMethod })} className={inputCls}>
              <option>NEFT/RTGS Demo</option>
              <option>UPI Demo</option>
              <option>Cheque Demo</option>
              <option>Bank Transfer Demo</option>
            </select>
          </FieldLabel>
          <FieldLabel label="Reference Note">
            <input value={payForm.referenceNote} onChange={(e) => setPayForm({ ...payForm, referenceNote: e.target.value })} placeholder="DEMO-TXN-..." className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button type="submit">Save Payment Entry</Button>
          </div>
        </form>
      </Modal>

      {/* Void / Reverse Modal */}
      <Modal open={revOpen} onClose={() => setRevOpen(false)} title={`${invoice.status === 'Draft' ? 'Void' : 'Reverse'} Invoice ${invoice.refCode}`} size="sm">
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">Historical record will be preserved with the reason below and balance zeroed.</p>
          <FieldLabel label="Reason" required>
            <textarea rows={2} value={revReason} onChange={(e) => setRevReason(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRevOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!revReason.trim()}
              onClick={() => {
                reverseOrVoidInvoice(invoice.id, invoice.status === 'Draft' ? 'Voided' : 'Reversed', revReason);
                setRevOpen(false);
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

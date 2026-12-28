import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  Plus,
  ReceiptIndianRupee,
  Search,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { formatDate, formatINR } from '../lib/format';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  FieldLabel,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export const BillingPage: React.FC = () => {
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const invoices = useAdSpaceStore((s) => s.invoices);
  const payments = useAdSpaceStore((s) => s.payments);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const clients = useAdSpaceStore((s) => s.clients);
  const settings = useAdSpaceStore((s) => s.settings);
  const createInvoiceFromBooking = useAdSpaceStore((s) => s.createInvoiceFromBooking);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [genOpen, setGenOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [extraLabel, setExtraLabel] = useState('');
  const [extraAmount, setExtraAmount] = useState(0);
  const [genErr, setGenErr] = useState('');

  const canWrite = canPerform(activeRole, 'billing:write');

  const unbilledBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !b.archived &&
          b.bookingStatus !== 'Cancelled' &&
          !invoices.some((i) => i.bookingId === b.id && i.status !== 'Voided' && i.status !== 'Reversed'),
      ),
    [bookings, invoices],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (inv.archived) return false;
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      if (q) {
        const c = clients.find((x) => x.id === inv.clientId);
        if (!`${inv.refCode} ${inv.campaignName} ${c?.alias ?? ''} ${inv.status}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [invoices, clients, search, statusFilter]);

  const summary = useMemo(() => {
    const active = filtered.filter((i) => i.status !== 'Voided' && i.status !== 'Reversed');
    return {
      billed: active.reduce((s, i) => s + i.totalAmount, 0),
      collected: active.reduce((s, i) => s + i.paidAmount, 0),
      due: active.reduce((s, i) => s + i.dueAmount, 0),
      overdueCount: active.filter((i) => i.status === 'Overdue').length,
    };
  }, [filtered]);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setGenErr('');
    const extras =
      extraLabel.trim() && Number(extraAmount) > 0
        ? [{ id: `ex-${Date.now()}`, label: extraLabel.trim(), amount: Number(extraAmount) }]
        : [];
    const res = createInvoiceFromBooking(selectedBookingId, extras);
    if (!res.ok) {
      setGenErr(res.error || 'Could not generate invoice.');
      return;
    }
    setGenOpen(false);
    setExtraLabel('');
    setExtraAmount(0);
    if (res.data) navigate(`/billing/${res.data.id}`);
  };

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['Invoice ID', 'Client', 'Campaign', 'Booked Days', 'Rate/Day', 'Extras', 'Total (INR)', 'Paid', 'Due', 'Status', 'Renewal Prospect'];
    const rows = filtered.map((i) => {
      const c = clients.find((x) => x.id === i.clientId);
      return [
        i.refCode,
        c?.alias ?? '',
        i.campaignName,
        i.bookedDays,
        i.ratePerDay,
        i.extrasTotal,
        i.totalAmount,
        i.paidAmount,
        i.dueAmount,
        i.status,
        i.renewalProspectDate ?? '',
      ];
    });
    if (kind === 'csv') exportToCSV('leo-adspace-billing', headers, rows);
    else exportToExcel('leo-adspace-billing', 'Billing Ledger', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} invoices (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Billing & Ledger"
        subtitle="Snapshot-based demo invoices, extras, local payment entries, dues, and renewal prospects."
        badge={`${payments.length} demo payments`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            {canWrite && (
              <Button
                size="sm"
                onClick={() => {
                  setGenErr('');
                  setSelectedBookingId(unbilledBookings[0]?.id ?? '');
                  setGenOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Generate Invoice
              </Button>
            )}
          </>
        }
      />

      <DemoNotice text="All invoice totals and payment entries are simulated local browser records using configured demo tax/currency settings. Not a real tax invoice or live payment gateway." />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Billed (Filtered)', val: formatINR(summary.billed, settings.rules.currencySymbol), color: 'text-slate-900 dark:text-white' },
          { label: 'Collected (Local Demo)', val: formatINR(summary.collected, settings.rules.currencySymbol), color: 'text-emerald-600' },
          { label: 'Outstanding Dues', val: formatINR(summary.due, settings.rules.currencySymbol), color: 'text-brand-700 dark:text-brand-300' },
          { label: 'Overdue Invoices', val: String(summary.overdueCount), color: 'text-rose-600' },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <div className="text-xs font-medium text-slate-500">{k.label}</div>
            <div className={`mt-1 text-2xl font-extrabold tracking-tight ${k.color}`}>{k.val}</div>
          </Card>
        ))}
      </div>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice ID, campaign, client…" className={`${inputCls} pl-8 py-1.5 text-xs`} />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
            <option value="All">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Posted">Posted</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Paid</option>
            <option value="Overdue">Overdue</option>
            <option value="Voided">Voided</option>
            <option value="Reversed">Reversed</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ReceiptIndianRupee className="h-6 w-6" />}
          title="No invoices found"
          description="Generate an invoice from a confirmed or active booking."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Invoice ID</th>
                  <th className="px-4 py-3">Campaign & Client</th>
                  <th className="px-4 py-3 text-right">Days × Rate</th>
                  <th className="px-4 py-3 text-right">Extras</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3">Renewal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((inv) => {
                  const client = clients.find((c) => c.id === inv.clientId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                        <Link to={`/billing/${inv.id}`} className="hover:underline">{inv.refCode}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{inv.campaignName}</div>
                        <div className="text-[11px] text-slate-500">{client?.alias ?? 'Client'}</div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {inv.bookedDays} × {formatINR(inv.ratePerDay, settings.rules.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500">
                        {formatINR(inv.extrasTotal, settings.rules.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                        {formatINR(inv.totalAmount, settings.rules.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-emerald-600 font-medium">
                        {formatINR(inv.paidAmount, settings.rules.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-semibold text-rose-600">
                        {formatINR(inv.dueAmount, settings.rules.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {inv.renewalProspectDate ? formatDate(inv.renewalProspectDate, settings.rules.dateFormat) : '—'}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/billing/${inv.id}`)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={genOpen} onClose={() => setGenOpen(false)} title="Generate Invoice from Booking" size="md">
        <form onSubmit={handleGenerate} className="space-y-3">
          {genErr && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{genErr}</div>}
          {unbilledBookings.length === 0 ? (
            <p className="text-xs text-slate-500">All active bookings already have invoices linked.</p>
          ) : (
            <>
              <FieldLabel label="Select Unbilled Booking" required>
                <select required value={selectedBookingId} onChange={(e) => setSelectedBookingId(e.target.value)} className={inputCls}>
                  {unbilledBookings.map((b) => (
                    <option key={b.id} value={b.id}>{b.refCode} — {b.campaignName} ({b.startDate} → {b.endDate})</option>
                  ))}
                </select>
              </FieldLabel>
              <div className="grid grid-cols-2 gap-3">
                <FieldLabel label="Optional Extra Charge Label">
                  <input value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} placeholder="e.g., Night mounting fee" className={inputCls} />
                </FieldLabel>
                <FieldLabel label={`Extra Amount (${settings.rules.currencySymbol})`}>
                  <input type="number" min={0} value={extraAmount} onChange={(e) => setExtraAmount(Number(e.target.value))} className={inputCls} />
                </FieldLabel>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>Cancel</Button>
                <Button type="submit">Create Draft Invoice</Button>
              </div>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
};

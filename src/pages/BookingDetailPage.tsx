import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  HardHat,
  History,
  Image as ImageIcon,
  ReceiptIndianRupee,
  RefreshCcw,
  XCircle,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { calcInclusiveDays, formatDate, formatDateTime, formatINR } from '../lib/format';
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

export const BookingDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const sites = useAdSpaceStore((s) => s.sites);
  const clients = useAdSpaceStore((s) => s.clients);
  const artworks = useAdSpaceStore((s) => s.artworks);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const invoices = useAdSpaceStore((s) => s.invoices);
  const settings = useAdSpaceStore((s) => s.settings);

  const updateBookingStatus = useAdSpaceStore((s) => s.updateBookingStatus);
  const rebookBooking = useAdSpaceStore((s) => s.rebookBooking);
  const createInvoiceFromBooking = useAdSpaceStore((s) => s.createInvoiceFromBooking);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [rebookOpen, setRebookOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [rebookStart, setRebookStart] = useState('');
  const [rebookEnd, setRebookEnd] = useState('');
  const [rebookReason, setRebookReason] = useState('');
  const [actionError, setActionError] = useState('');

  const booking = bookings.find((b) => b.id === id);
  if (!booking) {
    return (
      <EmptyState
        icon={<CalendarRange className="h-6 w-6" />}
        title="Booking not found"
        description="This booking record does not exist in local storage."
        action={<Button onClick={() => navigate('/bookings')}>Back to Calendar</Button>}
      />
    );
  }

  const site = sites.find((s) => s.id === booking.siteId);
  const client = clients.find((c) => c.id === booking.clientId);
  const linkedArt = artworks.filter((a) => a.bookingId === booking.id);
  const linkedField = fieldRecords.filter((f) => f.bookingId === booking.id);
  const linkedInvoice = invoices.find(
    (i) => i.bookingId === booking.id && i.status !== 'Voided' && i.status !== 'Reversed',
  );
  const days = calcInclusiveDays(booking.startDate, booking.endDate);

  const handleStatus = (status: 'Confirmed' | 'Active' | 'Completed', reason: string) => {
    setActionError('');
    const res = updateBookingStatus(booking.id, status, reason);
    if (!res.ok) {
      setActionError(res.error || 'Status transition blocked.');
      pushToast({ type: 'error', title: 'Action blocked', message: res.error });
    }
  };

  const handleCancel = () => {
    if (!cancelReason.trim()) return;
    updateBookingStatus(booking.id, 'Cancelled', cancelReason.trim());
    setCancelOpen(false);
    setCancelReason('');
  };

  const handleRebook = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    const res = rebookBooking(booking.id, rebookStart, rebookEnd, rebookReason || 'Rescheduled via detail view');
    if (!res.ok) {
      setActionError(res.error || 'Rebook conflict.');
      return;
    }
    setRebookOpen(false);
  };

  const handleGenerateInvoice = () => {
    setActionError('');
    const res = createInvoiceFromBooking(booking.id);
    if (!res.ok) {
      setActionError(res.error || 'Could not generate invoice.');
      pushToast({ type: 'error', title: 'Invoice blocked', message: res.error });
      return;
    }
    if (res.data) navigate(`/billing/${res.data.id}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/bookings" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Booking Calendar
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{booking.refCode}</span>
      </div>

      <PageHeader
        title={`${booking.refCode} — ${booking.campaignName}`}
        subtitle={`${site ? `${site.refCode} · ${site.title}` : 'Site'} • ${client?.alias ?? 'Client'} • ${days} days`}
        badge={booking.bookingStatus}
        actions={
          <>
            {canPerform(activeRole, 'bookings:write') && booking.bookingStatus === 'Hold' && (
              <Button size="sm" onClick={() => handleStatus('Confirmed', 'Converted soft hold to confirmed booking.')}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Hold
              </Button>
            )}
            {canPerform(activeRole, 'bookings:write') &&
              (booking.bookingStatus === 'Confirmed' || booking.bookingStatus === 'Rebooked') && (
                <Button size="sm" onClick={() => handleStatus('Active', 'Campaign activated after artwork check.')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Activate Campaign
                </Button>
              )}
            {canPerform(activeRole, 'bookings:write') && booking.bookingStatus === 'Active' && (
              <Button size="sm" variant="secondary" onClick={() => handleStatus('Completed', 'Campaign period ended and completed.')}>
                Mark Completed
              </Button>
            )}
            {canPerform(activeRole, 'bookings:write') &&
              booking.bookingStatus !== 'Cancelled' &&
              booking.bookingStatus !== 'Completed' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRebookStart(booking.startDate);
                    setRebookEnd(booking.endDate);
                    setRebookReason('');
                    setActionError('');
                    setRebookOpen(true);
                  }}
                >
                  <RefreshCcw className="h-3.5 w-3.5" /> Rebook
                </Button>
              )}
            {canPerform(activeRole, 'bookings:cancel') &&
              booking.bookingStatus !== 'Cancelled' &&
              booking.bookingStatus !== 'Completed' && (
                <Button size="sm" variant="danger" onClick={() => setCancelOpen(true)}>
                  <XCircle className="h-3.5 w-3.5" /> Cancel
                </Button>
              )}
            {canPerform(activeRole, 'billing:write') && !linkedInvoice && booking.bookingStatus !== 'Cancelled' && (
              <Button size="sm" variant="outline" onClick={handleGenerateInvoice}>
                <ReceiptIndianRupee className="h-3.5 w-3.5" /> Generate Invoice
              </Button>
            )}
            {linkedInvoice && (
              <Button size="sm" variant="outline" onClick={() => navigate(`/billing/${linkedInvoice.id}`)}>
                <ReceiptIndianRupee className="h-3.5 w-3.5" /> {linkedInvoice.refCode}
              </Button>
            )}
          </>
        }
      />

      {actionError && (
        <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-5">
          <Card className="p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Reservation Snapshot</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Site</div>
                <Link to={site ? `/sites/${site.id}` : '#'} className="font-semibold text-brand-600 hover:underline">
                  {site?.title ?? '—'}
                </Link>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Client</div>
                <div className="font-semibold">{client?.alias ?? '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Campaign Window</div>
                <div className="font-semibold">
                  {formatDate(booking.startDate, settings.rules.dateFormat)} → {formatDate(booking.endDate, settings.rules.dateFormat)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Duration</div>
                <div className="font-semibold">{days} days</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Installation Date</div>
                <div>{formatDate(booking.installationDate, settings.rules.dateFormat)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Removal Date</div>
                <div>{formatDate(booking.removalDate, settings.rules.dateFormat)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Rate Snapshot</div>
                <div className="font-bold text-brand-700 dark:text-brand-300">
                  {formatINR(booking.ratePerDaySnapshot, settings.rules.currencySymbol)} / day
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Production Charge</div>
                <div className="font-semibold">
                  {formatINR(booking.productionChargeSnapshot, settings.rules.currencySymbol)}
                </div>
              </div>
            </div>
            {booking.notes && (
              <div className="rounded-lg bg-slate-50 p-3 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                {booking.notes}
              </div>
            )}
          </Card>

          <Card>
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-brand-600" /> Status & Rebook History
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {booking.history.map((h) => (
                <div key={h.id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{h.action}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(h.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{h.detail}</p>
                  <div className="mt-0.5 text-[10px] text-slate-400">By {h.actor}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7 space-y-5">
          {/* Linked Artwork */}
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ImageIcon className="h-4 w-4 text-brand-600" /> Artwork Revisions ({linkedArt.length})
              </h2>
              {canPerform(activeRole, 'artwork:write') && (
                <Button size="sm" variant="outline" onClick={() => navigate(`/artwork?new=1&booking=${booking.id}`)}>
                  Log Artwork
                </Button>
              )}
            </div>
            {linkedArt.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                No artwork uploaded for this booking yet. Required before campaign activation.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {linkedArt.map((a) => (
                  <Link
                    key={a.id}
                    to={`/artwork/${a.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {a.refCode} · {a.fileName} ({a.artworkVersion})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Dimensions: {a.dimensions} {a.locked ? '• Locked' : ''}
                      </div>
                    </div>
                    <StatusBadge status={a.clientApproval} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Linked Field Records */}
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <HardHat className="h-4 w-4 text-brand-600" /> Field Installation & Removal ({linkedField.length})
              </h2>
              {canPerform(activeRole, 'installations:write') && (
                <Button size="sm" variant="outline" onClick={() => navigate(`/installations?new=1&booking=${booking.id}`)}>
                  Add Task
                </Button>
              )}
            </div>
            {linkedField.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No field tasks scheduled for this booking yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {linkedField.map((f) => (
                  <Link
                    key={f.id}
                    to={`/installations/${f.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{f.refCode} · {f.taskType}</div>
                      <div className="text-[11px] text-slate-500">
                        {f.assignedWorker} • Visit {formatDate(f.visitDate, settings.rules.dateFormat)}
                      </div>
                    </div>
                    <StatusBadge status={f.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Cancel Modal */}
      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel Booking" size="sm">
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Cancelling <strong>{booking.refCode}</strong> releases the site interval on the availability calendar while retaining history.
          </p>
          <FieldLabel label="Cancellation Reason" required>
            <textarea rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason for cancelling this hold or booking…" className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Back</Button>
            <Button variant="danger" onClick={handleCancel} disabled={!cancelReason.trim()}>Confirm Cancel</Button>
          </div>
        </div>
      </Modal>

      {/* Rebook Modal */}
      <Modal open={rebookOpen} onClose={() => setRebookOpen(false)} title="Rebook Campaign Interval" size="md">
        <form onSubmit={handleRebook} className="space-y-3">
          {actionError && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{actionError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="New Start Date" required>
              <input type="date" required value={rebookStart} onChange={(e) => setRebookStart(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="New End Date" required>
              <input type="date" required value={rebookEnd} onChange={(e) => setRebookEnd(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Reason for Rebooking" required>
            <input required value={rebookReason} onChange={(e) => setRebookReason(e.target.value)} placeholder="Client shifted campaign launch…" className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRebookOpen(false)}>Cancel</Button>
            <Button type="submit">Apply Rebook</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

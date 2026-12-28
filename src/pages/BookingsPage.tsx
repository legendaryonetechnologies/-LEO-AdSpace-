import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  List,
  Plus,
  Search,
} from 'lucide-react';
import { addDays, differenceInCalendarDays, format as formatDateFns, parseISO } from 'date-fns';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { findBookingConflicts } from '../lib/domainRules';
import { canPerform } from '../lib/permissions';
import { formatDate } from '../lib/format';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
import type { BookingStatus } from '../types/domain';
import {
  Button,
  Card,
  FieldLabel,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export const BookingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openNewInitially = searchParams.get('new') === '1';
  const presetSiteId = searchParams.get('site') || '';

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const sites = useAdSpaceStore((s) => s.sites);
  const clients = useAdSpaceStore((s) => s.clients);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const settings = useAdSpaceStore((s) => s.settings);
  const createBooking = useAdSpaceStore((s) => s.createBooking);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [timelineOrigin, setTimelineOrigin] = useState<string>('2026-12-15');
  const [timelineSpan, setTimelineSpan] = useState<30 | 45 | 60>(45);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(openNewInitially);
  const [formError, setFormError] = useState('');
  const defaultSite = sites.find((s) => s.id === presetSiteId) ?? sites.find((s) => !s.archived) ?? sites[0];

  const [form, setForm] = useState({
    siteId: defaultSite?.id ?? '',
    clientId: clients[0]?.id ?? '',
    campaignName: '',
    startDate: '2027-02-01',
    endDate: '2027-02-15',
    installationDate: '2027-01-31',
    removalDate: '2027-02-16',
    bookingStatus: 'Hold' as BookingStatus,
    ratePerDaySnapshot: defaultSite?.ratePerDay ?? 5000,
    productionChargeSnapshot: defaultSite?.productionChargeDefault ?? 12000,
    discountSnapshot: 0,
    notes: '',
  });

  const canWrite = canPerform(activeRole, 'bookings:write');

  const liveConflicts = useMemo(
    () =>
      form.siteId && form.startDate && form.endDate
        ? findBookingConflicts(bookings, form.siteId, form.startDate, form.endDate)
        : [],
    [bookings, form.siteId, form.startDate, form.endDate],
  );

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (b.archived) return false;
      if (statusFilter !== 'All' && b.bookingStatus !== statusFilter) return false;
      if (q) {
        const s = sites.find((x) => x.id === b.siteId);
        const c = clients.find((x) => x.id === b.clientId);
        if (!`${b.refCode} ${b.campaignName} ${s?.title ?? ''} ${c?.alias ?? ''}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [bookings, sites, clients, search, statusFilter]);

  const activeSites = useMemo(() => sites.filter((s) => !s.archived), [sites]);
  const originDate = parseISO(timelineOrigin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = createBooking({
      ...form,
      ratePerDaySnapshot: Number(form.ratePerDaySnapshot),
      productionChargeSnapshot: Number(form.productionChargeSnapshot),
      discountSnapshot: Number(form.discountSnapshot),
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create booking.');
      return;
    }
    setModalOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      searchParams.delete('site');
      setSearchParams(searchParams, { replace: true });
    }
    if (res.data) navigate(`/bookings/${res.data.id}`);
  };

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['Booking ID', 'Site', 'Client', 'Campaign', 'Start', 'End', 'Install', 'Removal', 'Status', 'Owner'];
    const rows = filteredBookings.map((b) => {
      const s = sites.find((x) => x.id === b.siteId);
      const c = clients.find((x) => x.id === b.clientId);
      return [
        b.refCode,
        s ? `${s.refCode} ${s.title}` : '',
        c?.alias ?? '',
        b.campaignName,
        b.startDate,
        b.endDate,
        b.installationDate,
        b.removalDate,
        b.bookingStatus,
        b.ownerName,
      ];
    });
    if (kind === 'csv') exportToCSV('leo-adspace-bookings', headers, rows);
    else exportToExcel('leo-adspace-bookings', 'Bookings', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filteredBookings.length} bookings (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Booking Calendar & Availability"
        subtitle="Overlap-checked campaign intervals, soft holds, installation/removal dates, and rebook history."
        badge={`${filteredBookings.length} bookings`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            {canWrite && (
              <Button size="sm" onClick={() => { setFormError(''); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Reserve Slot
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking ID, campaign, site…"
              className={`${inputCls} pl-8 py-1.5 text-xs`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Statuses</option>
            <option value="Hold">Hold</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Active">Active</option>
            <option value="Rebooked">Rebooked</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {viewMode === 'timeline' && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTimelineOrigin(formatDateFns(addDays(originDate, -14), 'yyyy-MM-dd'))}
                aria-label="Previous 2 weeks"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTimelineOrigin('2026-12-15')}
              >
                Today Window
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTimelineOrigin(formatDateFns(addDays(originDate, 14), 'yyyy-MM-dd'))}
                aria-label="Next 2 weeks"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <select
                value={timelineSpan}
                onChange={(e) => setTimelineSpan(Number(e.target.value) as 30 | 45 | 60)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value={30}>30 Days</option>
                <option value={45}>45 Days</option>
                <option value={60}>60 Days</option>
              </select>
            </div>
          )}

          <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewMode === 'timeline' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-500'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" /> Timeline
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewMode === 'table' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-500'
              }`}
            >
              <List className="h-3.5 w-3.5" /> Table
            </button>
          </div>
        </div>
      </Card>

      {viewMode === 'timeline' ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 px-5 py-2.5 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-brand-600" /> Active</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-indigo-600" /> Confirmed / Rebooked</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-amber-400" /> Soft Hold</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-slate-400" /> Completed</span>
            <span className="ml-auto text-slate-400">
              {formatDateFns(originDate, 'dd MMM yyyy')} → {formatDateFns(addDays(originDate, timelineSpan - 1), 'dd MMM yyyy')}
            </span>
          </div>
          <div className="overflow-x-auto p-4">
            <div className="min-w-[880px] space-y-2">
              <div className="grid grid-cols-[220px_1fr] items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                <span>Site Inventory</span>
                <div className="flex justify-between px-1">
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
                    <span key={frac}>
                      {formatDateFns(addDays(originDate, Math.round(frac * (timelineSpan - 1))), 'dd MMM')}
                    </span>
                  ))}
                </div>
              </div>
              {activeSites.map((site) => {
                const rowBookings = filteredBookings.filter(
                  (b) => b.siteId === site.id && b.bookingStatus !== 'Cancelled',
                );
                return (
                  <div
                    key={site.id}
                    className="grid grid-cols-[220px_1fr] items-center gap-2 rounded-lg py-1 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <Link to={`/sites/${site.id}`} className="min-w-0 pr-2 hover:text-brand-600">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {site.refCode} · {site.title}
                      </div>
                      <div className="truncate text-[10px] text-slate-500">
                        {site.format} • {site.dimensions}
                      </div>
                    </Link>
                    <div className="relative h-8 rounded-md bg-slate-100 dark:bg-slate-800/70">
                      {rowBookings.map((b) => {
                        const sOff = differenceInCalendarDays(parseISO(b.startDate), originDate);
                        const eOff = differenceInCalendarDays(parseISO(b.endDate), originDate);
                        const leftIdx = Math.max(0, sOff);
                        const rightIdx = Math.min(timelineSpan, eOff + 1);
                        if (rightIdx <= 0 || leftIdx >= timelineSpan) return null;
                        const leftPct = (leftIdx / timelineSpan) * 100;
                        const widthPct = Math.max(3, ((rightIdx - leftIdx) / timelineSpan) * 100);
                        const cls =
                          b.bookingStatus === 'Active'
                            ? 'bg-brand-600 text-white hover:bg-brand-700'
                            : b.bookingStatus === 'Hold'
                            ? 'bg-amber-400 text-slate-900 hover:bg-amber-500'
                            : b.bookingStatus === 'Completed'
                            ? 'bg-slate-400 text-white'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700';
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => navigate(`/bookings/${b.id}`)}
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            title={`${b.refCode}: ${b.campaignName} (${b.startDate} → ${b.endDate}) [${b.bookingStatus}]`}
                            className={`absolute top-1 bottom-1 truncate rounded px-2 text-left text-[10px] font-semibold shadow-sm transition cursor-pointer ${cls}`}
                          >
                            {b.refCode} · {b.campaignName}
                          </button>
                        );
                      })}
                      {site.status === 'Maintenance' && rowBookings.length === 0 && (
                        <div className="flex h-full items-center justify-center text-[10px] font-semibold text-slate-500">
                          Maintenance Blocked
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Start / End</th>
                  <th className="px-4 py-3">Install / Removal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBookings.map((b) => {
                  const s = sites.find((x) => x.id === b.siteId);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                        <Link to={`/bookings/${b.id}`} className="hover:underline">{b.refCode}</Link>
                      </td>
                      <td className="px-4 py-3">{s ? `${s.refCode} · ${s.title}` : '—'}</td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{b.campaignName}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(b.startDate, settings.rules.dateFormat)} → {formatDate(b.endDate, settings.rules.dateFormat)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        In: {formatDate(b.installationDate, settings.rules.dateFormat)}<br />
                        Out: {formatDate(b.removalDate, settings.rules.dateFormat)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={b.bookingStatus} /></td>
                      <td className="px-4 py-3 text-slate-500">{b.ownerName}</td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/bookings/${b.id}`)}>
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

      {/* Reserve Slot Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reserve Campaign Booking / Hold"
        subtitle="Overlap detection prevents double-booking active or held periods on the same site."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label="Media Site" required>
              <select
                required
                value={form.siteId}
                onChange={(e) => {
                  const s = sites.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    siteId: e.target.value,
                    ratePerDaySnapshot: s?.ratePerDay ?? form.ratePerDaySnapshot,
                    productionChargeSnapshot: s?.productionChargeDefault ?? form.productionChargeSnapshot,
                  });
                }}
                className={inputCls}
              >
                {activeSites.map((s) => (
                  <option key={s.id} value={s.id}>{s.refCode} — {s.title}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Client Alias" required>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className={inputCls}
              >
                {clients.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>{c.refCode} — {c.alias}</option>
                ))}
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Campaign Name" required>
            <input
              required
              value={form.campaignName}
              onChange={(e) => setForm({ ...form, campaignName: e.target.value })}
              placeholder="e.g., Festive Auto Fest — OMR"
              className={inputCls}
            />
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <FieldLabel label="Start Date" required>
              <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="End Date" required>
              <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Install Date">
              <input type="date" value={form.installationDate} onChange={(e) => setForm({ ...form, installationDate: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Removal Date">
              <input type="date" value={form.removalDate} onChange={(e) => setForm({ ...form, removalDate: e.target.value })} className={inputCls} />
            </FieldLabel>
          </div>

          <div
            className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
              liveConflicts.length > 0
                ? 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-800'
                : 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-800'
            }`}
          >
            {liveConflicts.length > 0 ? (
              <>
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Overlap blocked: {liveConflicts.map((c) => `${c.refCode} (${c.startDate} → ${c.endDate})`).join(', ')}. Adjust dates to resolve.
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>No overlap conflicts detected on this site for the selected interval.</span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FieldLabel label="Booking Status">
              <select value={form.bookingStatus} onChange={(e) => setForm({ ...form, bookingStatus: e.target.value as BookingStatus })} className={inputCls}>
                <option value="Hold">Hold (Soft Reserve)</option>
                <option value="Confirmed">Confirmed</option>
              </select>
            </FieldLabel>
            <FieldLabel label={`Rate Snapshot (${settings.rules.currencySymbol}/day)`}>
              <input type="number" min={0} value={form.ratePerDaySnapshot} onChange={(e) => setForm({ ...form, ratePerDaySnapshot: Number(e.target.value) })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label={`Production Charge (${settings.rules.currencySymbol})`}>
              <input type="number" min={0} value={form.productionChargeSnapshot} onChange={(e) => setForm({ ...form, productionChargeSnapshot: Number(e.target.value) })} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Notes">
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={liveConflicts.length > 0}>Reserve Interval</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

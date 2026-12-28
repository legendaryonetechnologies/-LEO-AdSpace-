import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarRange,
  FilePlus2,
  HardHat,
  Image as ImageIcon,
  MapPin,
  Percent,
  Plus,
  ReceiptIndianRupee,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, differenceInCalendarDays, format as formatDateFns, parseISO } from 'date-fns';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { calcSiteOccupancyPct } from '../lib/domainRules';
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import { canPerform } from '../lib/permissions';
import {
  Button,
  Card,
  DemoNotice,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';

const PIE_COLORS = ['#7c3aed', '#4f46e5', '#0f172a', '#64748b', '#a78bfa', '#38bdf8'];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [branchFilter, setBranchFilter] = useState('All');
  const [windowDays, setWindowDays] = useState<30 | 60>(30);

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const sites = useAdSpaceStore((s) => s.sites);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const artworks = useAdSpaceStore((s) => s.artworks);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const invoices = useAdSpaceStore((s) => s.invoices);
  const auditLog = useAdSpaceStore((s) => s.auditLog);
  const settings = useAdSpaceStore((s) => s.settings);

  const todayStr = '2026-12-28';
  const today = parseISO(todayStr);
  const periodEndStr = formatDateFns(addDays(today, windowDays - 1), 'yyyy-MM-dd');

  const filteredSites = useMemo(
    () =>
      sites.filter(
        (s) =>
          !s.archived &&
          (branchFilter === 'All' || s.branch === branchFilter),
      ),
    [sites, branchFilter],
  );

  const siteIdSet = useMemo(() => new Set(filteredSites.map((s) => s.id)), [filteredSites]);

  const filteredBookings = useMemo(
    () => bookings.filter((b) => !b.archived && siteIdSet.has(b.siteId)),
    [bookings, siteIdSet],
  );

  const occupancy = useMemo(
    () => calcSiteOccupancyPct(filteredSites, filteredBookings, todayStr, periodEndStr),
    [filteredSites, filteredBookings, periodEndStr],
  );

  const campaignsStartingSoon = useMemo(
    () =>
      filteredBookings.filter((b) => {
        if (b.bookingStatus === 'Cancelled' || b.bookingStatus === 'Completed') return false;
        const diff = differenceInCalendarDays(parseISO(b.startDate), today);
        return diff >= 0 && diff <= 21;
      }),
    [filteredBookings, today],
  );

  const pendingArtworks = useMemo(
    () =>
      artworks.filter(
        (a) =>
          !a.archived &&
          siteIdSet.has(a.siteId) &&
          (a.clientApproval === 'Pending' || a.clientApproval === 'Changes Requested'),
      ),
    [artworks, siteIdSet],
  );

  const openFieldTasks = useMemo(
    () =>
      fieldRecords.filter(
        (f) =>
          !f.archived &&
          siteIdSet.has(f.siteId) &&
          (f.status === 'Scheduled' || f.status === 'In Progress' || f.status === 'Issue Flagged'),
      ),
    [fieldRecords, siteIdSet],
  );

  const totalAccountDues = useMemo(
    () =>
      invoices
        .filter(
          (i) =>
            !i.archived &&
            siteIdSet.has(i.siteId) &&
            i.status !== 'Voided' &&
            i.status !== 'Reversed' &&
            i.status !== 'Draft',
        )
        .reduce((sum, i) => sum + i.dueAmount, 0),
    [invoices, siteIdSet],
  );

  const branchRevenueData = useMemo(() => {
    const map = new Map<string, { branch: string; billed: number; collected: number }>();
    for (const inv of invoices) {
      if (inv.archived || inv.status === 'Voided' || inv.status === 'Reversed') continue;
      const site = sites.find((s) => s.id === inv.siteId);
      const branch = site?.branch ?? 'Other';
      const cur = map.get(branch) ?? { branch, billed: 0, collected: 0 };
      cur.billed += inv.totalAmount;
      cur.collected += inv.paidAmount;
      map.set(branch, cur);
    }
    return Array.from(map.values());
  }, [invoices, sites]);

  const formatMixData = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filteredSites) {
      map.set(s.format, (map.get(s.format) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredSites]);

  const exceptions = useMemo(() => {
    const items: Array<{ label: string; detail: string; severity: string; to: string }> = [];
    for (const art of pendingArtworks.filter((a) => a.clientApproval === 'Changes Requested')) {
      items.push({
        label: `${art.refCode} Revision Required`,
        detail: `${art.campaignName} (${art.dimensions} vs ${art.expectedDimensions})`,
        severity: 'Changes Requested',
        to: `/artwork/${art.id}`,
      });
    }
    for (const f of openFieldTasks.filter((t) => t.status === 'Issue Flagged')) {
      items.push({
        label: `${f.refCode} Field Issue`,
        detail: f.issueNote || f.campaignName,
        severity: 'Issue Flagged',
        to: `/installations/${f.id}`,
      });
    }
    for (const inv of invoices.filter((i) => !i.archived && i.status === 'Overdue')) {
      items.push({
        label: `${inv.refCode} Overdue`,
        detail: `${inv.campaignName} — Due ${formatINR(inv.dueAmount, settings.rules.currencySymbol)}`,
        severity: 'Overdue',
        to: `/billing/${inv.id}`,
      });
    }
    for (const b of filteredBookings.filter((bk) => bk.bookingStatus === 'Hold')) {
      items.push({
        label: `${b.refCode} Hold Active`,
        detail: `${b.campaignName} — expires ${formatDate(b.holdExpiresAt, settings.rules.dateFormat)}`,
        severity: 'Hold',
        to: `/bookings/${b.id}`,
      });
    }
    return items.slice(0, 6);
  }, [pendingArtworks, openFieldTasks, invoices, filteredBookings, settings.rules]);

  // Compact timeline rows
  const timelineStart = addDays(today, -4);
  const timelineDays = 32;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Dashboard"
        subtitle="Live inventory availability, campaign queues, and revenue derived from local browser records."
        badge="Demo Session"
        actions={
          <>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter dashboard by branch"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="All">All Branches</option>
              {settings.dictionaries.branches.map((br) => (
                <option key={br} value={br}>
                  {br}
                </option>
              ))}
            </select>
            <select
              value={windowDays}
              onChange={(e) => setWindowDays(Number(e.target.value) as 30 | 60)}
              aria-label="Occupancy window"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value={30}>Next 30 Days</option>
              <option value={60}>Next 60 Days</option>
            </select>
            {canPerform(activeRole, 'proposals:write') && (
              <Button size="sm" onClick={() => navigate('/proposals?new=1')}>
                <FilePlus2 className="h-3.5 w-3.5" /> New Quote
              </Button>
            )}
            {canPerform(activeRole, 'sites:write') && (
              <Button size="sm" variant="outline" onClick={() => navigate('/sites?new=1')}>
                <Plus className="h-3.5 w-3.5" /> Register Site
              </Button>
            )}
          </>
        }
      />

      <DemoNotice text="All bookings, artwork approvals, field proof logs, and payments in LEO AdSpace are simulated frontend-only demo records stored locally in your browser. No live maps, GPS tracking, audience reach claims, or external transactions are connected." />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {[
          {
            label: 'Booked Media Sites',
            value: `${occupancy.bookedSitesCount} / ${filteredSites.length}`,
            sub: `${windowDays}-day active window`,
            icon: MapPin,
            accent: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-300',
            to: '/sites',
          },
          {
            label: 'Occupancy Rate',
            value: `${occupancy.occupancyPct}%`,
            sub: `${occupancy.bookedSiteDays} / ${occupancy.totalSiteDays} site-days`,
            icon: Percent,
            accent: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300',
            to: '/bookings',
          },
          {
            label: 'Campaigns Starting',
            value: String(campaignsStartingSoon.length),
            sub: 'Starting within 21 days',
            icon: CalendarClock,
            accent: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300',
            to: '/bookings',
          },
          {
            label: 'Artwork Approvals',
            value: String(pendingArtworks.length),
            sub: 'Pending or changes req.',
            icon: ImageIcon,
            accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300',
            to: '/artwork',
          },
          {
            label: 'Installation Tasks',
            value: String(openFieldTasks.length),
            sub: 'Open field queue',
            icon: HardHat,
            accent: 'text-purple-600 bg-purple-50 dark:bg-purple-950/60 dark:text-purple-300',
            to: '/installations',
          },
          {
            label: 'Account Dues',
            value: formatINR(totalAccountDues, settings.rules.currencySymbol),
            sub: 'Posted & overdue balance',
            icon: ReceiptIndianRupee,
            accent: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300',
            to: '/billing',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="group rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {kpi.value}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{kpi.sub}</span>
                <ArrowRight className="h-3 w-3 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100 text-brand-600" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Availability Timeline Preview (Product-specific centerpiece) */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-brand-600" />
              Site Availability Timeline (32-Day Rolling View)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any booking bar to open its campaign record. Violet = Active, Indigo = Confirmed, Amber = Hold.
            </p>
          </div>
          <Link
            to="/bookings"
            className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
          >
            Open Full Calendar →
          </Link>
        </div>
        <div className="overflow-x-auto p-4">
          <div className="min-w-[760px] space-y-1.5">
            <div className="grid grid-cols-[210px_1fr] items-center gap-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              <span>Media Site</span>
              <div className="flex justify-between px-1">
                <span>{formatDateFns(timelineStart, 'dd MMM')}</span>
                <span>{formatDateFns(addDays(timelineStart, 8), 'dd MMM')}</span>
                <span>{formatDateFns(addDays(timelineStart, 16), 'dd MMM')}</span>
                <span>{formatDateFns(addDays(timelineStart, 24), 'dd MMM')}</span>
                <span>{formatDateFns(addDays(timelineStart, 31), 'dd MMM')}</span>
              </div>
            </div>
            {filteredSites.slice(0, 8).map((site) => {
              const siteBookings = filteredBookings.filter(
                (b) => b.siteId === site.id && b.bookingStatus !== 'Cancelled',
              );
              return (
                <div
                  key={site.id}
                  className="grid grid-cols-[210px_1fr] items-center gap-2 rounded-lg py-1 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <Link
                    to={`/sites/${site.id}`}
                    className="min-w-0 pr-2 hover:text-brand-600"
                  >
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {site.refCode} · {site.title}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">
                      {site.format} • {site.dimensions}
                    </div>
                  </Link>
                  <div className="relative h-7 rounded-md bg-slate-100 dark:bg-slate-800/80">
                    {/* Today marker */}
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500/70"
                      style={{ left: `${(4 / timelineDays) * 100}%` }}
                      title="Today (28 Dec 2026)"
                    />
                    {siteBookings.map((b) => {
                      const startOffset = differenceInCalendarDays(parseISO(b.startDate), timelineStart);
                      const endOffset = differenceInCalendarDays(parseISO(b.endDate), timelineStart);
                      const leftIdx = Math.max(0, startOffset);
                      const rightIdx = Math.min(timelineDays, endOffset + 1);
                      if (rightIdx <= 0 || leftIdx >= timelineDays) return null;
                      const leftPct = (leftIdx / timelineDays) * 100;
                      const widthPct = Math.max(3, ((rightIdx - leftIdx) / timelineDays) * 100);
                      const barColor =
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
                          title={`${b.refCode}: ${b.campaignName} (${b.startDate} → ${b.endDate}) [${b.bookingStatus}]`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-1 bottom-1 truncate rounded px-1.5 text-left text-[10px] font-semibold shadow-sm transition cursor-pointer ${barColor}`}
                        >
                          {b.refCode} · {b.campaignName}
                        </button>
                      );
                    })}
                    {site.status === 'Maintenance' && (
                      <div className="flex h-full items-center justify-center text-[10px] font-semibold text-slate-500">
                        Maintenance Window
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Working Queue + Activity + Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Exceptions & Attention Queue
            </h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              {exceptions.length} open
            </span>
          </div>
          <div className="divide-y divide-slate-100 flex-1 dark:divide-slate-800">
            {exceptions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No exceptions flagged for this filter.
              </div>
            ) : (
              exceptions.map((ex, i) => (
                <Link
                  key={`${ex.to}-${i}`}
                  to={ex.to}
                  className="flex items-start justify-between gap-3 px-5 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {ex.label}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {ex.detail}
                    </p>
                  </div>
                  <StatusBadge status={ex.severity} />
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card className="lg:col-span-7 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Billed vs. Collected by Branch (Demo INR)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click Billing & Ledger for invoice drill-downs.
              </p>
            </div>
            <Link to="/reports" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
              Full Reports →
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchRevenueData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="branch" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(v) => formatINR(Number(v ?? 0), settings.rules.currencySymbol)}
                />
                <Bar dataKey="billed" name="Billed" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 p-5">
          <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
            Site Inventory by Format
          </h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Click a slice or visit Sites to filter the gallery.
          </p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={formatMixData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={2}
                  onClick={(entry) => {
                    if (entry?.name) navigate(`/sites?format=${encodeURIComponent(String(entry.name))}`);
                  }}
                  className="cursor-pointer"
                >
                  {formatMixData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {formatMixData.map((d, idx) => (
              <Link
                key={d.name}
                to={`/sites?format=${encodeURIComponent(d.name)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:text-slate-300"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                {d.name}: {d.value}
              </Link>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Operational Activity
            </h2>
            <Link to="/settings?tab=activity" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
              Audit Log →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditLog.slice(0, 6).map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {entry.action}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {entry.module}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {entry.details}
                  </p>
                </div>
                <div className="shrink-0 text-right text-[10px] text-slate-400">
                  <div>{entry.actor}</div>
                  <div>{formatDateTime(entry.timestamp)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { calcSiteOccupancyPct, overlapDays } from '../lib/domainRules';
import { calcInclusiveDays, formatINR } from '../lib/format';
import { exportTableToPDF, exportToCSV, exportToExcel } from '../lib/exportUtils';
import {
  Button,
  Card,
  DemoNotice,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export const ReportsPage: React.FC = () => {
  const sites = useAdSpaceStore((s) => s.sites);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const invoices = useAdSpaceStore((s) => s.invoices);
  const clients = useAdSpaceStore((s) => s.clients);
  const settings = useAdSpaceStore((s) => s.settings);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [periodStart, setPeriodStart] = useState('2026-11-01');
  const [periodEnd, setPeriodEnd] = useState('2027-01-31');
  const [branchFilter, setBranchFilter] = useState('All');

  const activeSites = useMemo(
    () => sites.filter((s) => !s.archived && (branchFilter === 'All' || s.branch === branchFilter)),
    [sites, branchFilter],
  );
  const siteIds = useMemo(() => new Set(activeSites.map((s) => s.id)), [activeSites]);

  const occupancy = useMemo(
    () => calcSiteOccupancyPct(activeSites, bookings, periodStart, periodEnd),
    [activeSites, bookings, periodStart, periodEnd],
  );

  const siteMatrix = useMemo(() => {
    const totalDays = calcInclusiveDays(periodStart, periodEnd);
    return activeSites.map((site) => {
      const bDays = bookings
        .filter((b) => !b.archived && b.siteId === site.id && b.bookingStatus !== 'Cancelled')
        .reduce(
          (sum, b) =>
            sum + overlapDays({ startDate: b.startDate, endDate: b.endDate }, { startDate: periodStart, endDate: periodEnd }),
          0,
        );
      const capped = Math.min(bDays, totalDays);
      const occPct = totalDays > 0 ? Math.round((capped / totalDays) * 1000) / 10 : 0;
      const rev = invoices
        .filter(
          (i) =>
            !i.archived &&
            i.siteId === site.id &&
            i.status !== 'Voided' &&
            i.status !== 'Reversed' &&
            i.issueDate >= periodStart &&
            i.issueDate <= periodEnd,
        )
        .reduce((s, i) => s + i.totalAmount, 0);
      return { site, bookedDays: capped, totalDays, occPct, revenue: rev };
    });
  }, [activeSites, bookings, invoices, periodStart, periodEnd]);

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (i) =>
          !i.archived &&
          siteIds.has(i.siteId) &&
          i.status !== 'Voided' &&
          i.status !== 'Reversed' &&
          i.issueDate >= periodStart &&
          i.issueDate <= periodEnd,
      ),
    [invoices, siteIds, periodStart, periodEnd],
  );

  const revTotals = useMemo(
    () => ({
      billed: filteredInvoices.reduce((s, i) => s + i.totalAmount, 0),
      collected: filteredInvoices.reduce((s, i) => s + i.paidAmount, 0),
      due: filteredInvoices.reduce((s, i) => s + i.dueAmount, 0),
    }),
    [filteredInvoices],
  );

  const handleExport = (kind: 'csv' | 'xlsx' | 'pdf') => {
    const headers = ['Site ID', 'Title', 'Branch', 'Format', 'Booked Days', 'Period Days', 'Occupancy %', 'Billed Revenue (INR)'];
    const rows = siteMatrix.map((m) => [
      m.site.refCode,
      m.site.title,
      m.site.branch,
      m.site.format,
      m.bookedDays,
      m.totalDays,
      `${m.occPct}%`,
      m.revenue,
    ]);
    if (kind === 'csv') exportToCSV('leo-adspace-occupancy-report', headers, rows);
    else if (kind === 'xlsx') exportToExcel('leo-adspace-occupancy-report', 'Occupancy & Revenue', headers, rows);
    else
      exportTableToPDF(
        'Site Occupancy & Period Revenue Report',
        `Period: ${periodStart} to ${periodEnd} • Branch: ${branchFilter}`,
        headers,
        rows,
        settings,
        'leo-adspace-occupancy-report',
      );
    pushToast({ type: 'success', title: `Exported report (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Occupancy rates, period revenue summaries, and exportable tables computed from live store data."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button size="sm" onClick={() => handleExport('pdf')}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
          </>
        }
      />

      <DemoNotice text="All totals, percentages, and exports use the exact selected period & branch filters over simulated local browser data." />

      <Card className="no-print p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">Period Start</div>
            <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className={`${inputCls} py-1.5 text-xs`} />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">Period End</div>
            <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className={`${inputCls} py-1.5 text-xs`} />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">Branch</div>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className={`${inputCls} py-1.5 text-xs`}>
              <option value="All">All Branches</option>
              {settings.dictionaries.branches.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Average Site Occupancy</div>
          <div className="mt-1 text-2xl font-extrabold text-brand-700 dark:text-brand-300">{occupancy.occupancyPct}%</div>
          <div className="text-[11px] text-slate-400">{occupancy.bookedSiteDays} / {occupancy.totalSiteDays} site-days</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Period Billed Revenue</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{formatINR(revTotals.billed, settings.rules.currencySymbol)}</div>
          <div className="text-[11px] text-slate-400">{filteredInvoices.length} active invoices</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Collected (Demo)</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600">{formatINR(revTotals.collected, settings.rules.currencySymbol)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Outstanding Dues</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-600">{formatINR(revTotals.due, settings.rules.currencySymbol)}</div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Occupancy % by Media Site</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={siteMatrix.map((m) => ({ name: m.site.refCode, occPct: m.occPct, revenue: m.revenue }))}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip formatter={(v) => `${v}%`} />
              <Bar dataKey="occPct" name="Occupancy %" fill="#7c3aed" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Site Occupancy & Revenue Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Site</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3 text-right">Booked / Period Days</th>
                <th className="px-4 py-3 text-right">Occupancy</th>
                <th className="px-4 py-3 text-right">Billed Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {siteMatrix.map((m) => (
                <tr key={m.site.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-semibold text-brand-700 dark:text-brand-300">
                    <Link to={`/sites/${m.site.id}`} className="hover:underline">{m.site.refCode} · {m.site.title}</Link>
                  </td>
                  <td className="px-4 py-2.5">{m.site.branch}</td>
                  <td className="px-4 py-2.5">{m.site.format}</td>
                  <td className="px-4 py-2.5 text-right">{m.bookedDays} / {m.totalDays}</td>
                  <td className="px-4 py-2.5 text-right font-bold">{m.occPct}%</td>
                  <td className="px-4 py-2.5 text-right font-semibold">{formatINR(m.revenue, settings.rules.currencySymbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Underlying Period Invoices ({filteredInvoices.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-2.5">Invoice</th>
                <th className="px-4 py-2.5">Client</th>
                <th className="px-4 py-2.5">Campaign</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Due</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.map((inv) => {
                const c = clients.find((x) => x.id === inv.clientId);
                return (
                  <tr key={inv.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-brand-700 dark:text-brand-300">
                      <Link to={`/billing/${inv.id}`} className="hover:underline">{inv.refCode}</Link>
                    </td>
                    <td className="px-4 py-2.5">{c?.alias ?? '—'}</td>
                    <td className="px-4 py-2.5">{inv.campaignName}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{formatINR(inv.totalAmount, settings.rules.currencySymbol)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-600">{formatINR(inv.dueAmount, settings.rules.currencySymbol)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={inv.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

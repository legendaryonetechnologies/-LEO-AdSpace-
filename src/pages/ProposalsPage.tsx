import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { calculateProposalQuote, findBookingConflicts } from '../lib/domainRules';
import { formatDate, formatINR } from '../lib/format';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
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

export const ProposalsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'clients' ? 'clients' : 'proposals';
  const openNewInitially = searchParams.get('new') === '1';
  const presetSiteId = searchParams.get('site') || '';

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const proposals = useAdSpaceStore((s) => s.proposals);
  const clients = useAdSpaceStore((s) => s.clients);
  const sites = useAdSpaceStore((s) => s.sites);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const settings = useAdSpaceStore((s) => s.settings);
  const createProposal = useAdSpaceStore((s) => s.createProposal);
  const createClient = useAdSpaceStore((s) => s.createClient);
  const duplicateProposal = useAdSpaceStore((s) => s.duplicateProposal);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [tab, setTab] = useState<'proposals' | 'clients'>(initialTab);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [proposalModalOpen, setProposalModalOpen] = useState(openNewInitially);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const defaultSite = sites.find((s) => s.id === presetSiteId) ?? sites.find((s) => !s.archived) ?? sites[0];

  const [propForm, setPropForm] = useState({
    clientId: clients[0]?.id ?? '',
    siteId: defaultSite?.id ?? '',
    campaignObjective: '',
    startDate: '2027-01-15',
    endDate: '2027-02-03',
    ratePerDay: defaultSite?.ratePerDay ?? 5000,
    productionCharge: defaultSite?.productionChargeDefault ?? 12000,
    discount: 0,
    reviewNotes: '',
    altSiteId: '',
  });

  const [clientForm, setClientForm] = useState({
    alias: '',
    contactLabel: '',
    phoneDemo: '+91 90000 00000',
    emailDemo: 'client.demo@example.invalid',
    city: 'Chennai',
    industry: settings.dictionaries.industries[0] ?? 'Retail',
    notes: '',
  });

  const canWrite = canPerform(activeRole, 'proposals:write');
  const canWriteClient = canPerform(activeRole, 'clients:write');

  const liveCalc = useMemo(
    () =>
      calculateProposalQuote(
        propForm.startDate,
        propForm.endDate,
        Number(propForm.ratePerDay),
        Number(propForm.productionCharge),
        Number(propForm.discount),
      ),
    [propForm],
  );

  const liveConflicts = useMemo(() => {
    if (!propForm.siteId || liveCalc.bookedDays <= 0) return [];
    return findBookingConflicts(bookings, propForm.siteId, propForm.startDate, propForm.endDate);
  }, [bookings, propForm.siteId, propForm.startDate, propForm.endDate, liveCalc.bookedDays]);

  const filteredProposals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return proposals.filter((p) => {
      if (p.archived) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (q) {
        const client = clients.find((c) => c.id === p.clientId);
        const site = sites.find((s) => s.id === p.siteId);
        const hay = `${p.refCode} ${p.campaignObjective} ${client?.alias ?? ''} ${site?.title ?? ''} ${p.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [proposals, clients, sites, search, statusFilter]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (c.archived) return false;
      if (q && !`${c.refCode} ${c.alias} ${c.city} ${c.industry}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [clients, search]);

  const handleSiteSelect = (siteId: string) => {
    const s = sites.find((x) => x.id === siteId);
    setPropForm((f) => ({
      ...f,
      siteId,
      ratePerDay: s?.ratePerDay ?? f.ratePerDay,
      productionCharge: s?.productionChargeDefault ?? f.productionCharge,
    }));
  };

  const handleCreateProposal = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = createProposal({
      clientId: propForm.clientId,
      siteId: propForm.siteId,
      campaignObjective: propForm.campaignObjective,
      startDate: propForm.startDate,
      endDate: propForm.endDate,
      ratePerDay: Number(propForm.ratePerDay),
      productionCharge: Number(propForm.productionCharge),
      discount: Number(propForm.discount),
      reviewNotes: propForm.reviewNotes,
      altSiteIds: propForm.altSiteId ? [propForm.altSiteId] : [],
      status: 'Sent',
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create proposal.');
      return;
    }
    setProposalModalOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      searchParams.delete('site');
      setSearchParams(searchParams, { replace: true });
    }
    if (res.data) navigate(`/proposals/${res.data.id}`);
  };

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = createClient(clientForm);
    if (!res.ok) {
      setFormError(res.error || 'Could not create client.');
      return;
    }
    setClientModalOpen(false);
    setClientForm({
      alias: '',
      contactLabel: '',
      phoneDemo: '+91 90000 00000',
      emailDemo: 'client.demo@example.invalid',
      city: 'Chennai',
      industry: settings.dictionaries.industries[0] ?? 'Retail',
      notes: '',
    });
  };

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['Proposal ID', 'Client', 'Objective', 'Site', 'Start', 'End', 'Days', 'Rate/Day', 'Production', 'Discount', 'Total (INR)', 'Status'];
    const rows = filteredProposals.map((p) => {
      const c = clients.find((x) => x.id === p.clientId);
      const s = sites.find((x) => x.id === p.siteId);
      return [
        p.refCode,
        c?.alias ?? '',
        p.campaignObjective,
        s ? `${s.refCode} ${s.title}` : '',
        p.startDate,
        p.endDate,
        p.bookedDays,
        p.ratePerDay,
        p.productionCharge,
        p.discount,
        p.totalAmount,
        p.status,
      ];
    });
    if (kind === 'csv') exportToCSV('leo-adspace-proposals', headers, rows);
    else exportToExcel('leo-adspace-proposals', 'Proposals', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filteredProposals.length} proposals (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Clients & Proposals"
        subtitle="Availability-checked campaign quotes, site comparison, and locked accepted price snapshots."
        badge={tab === 'proposals' ? `${filteredProposals.length} proposals` : `${filteredClients.length} clients`}
        actions={
          <>
            {tab === 'proposals' && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canWriteClient && (
              <Button variant="outline" size="sm" onClick={() => setClientModalOpen(true)}>
                <Users className="h-3.5 w-3.5" /> Add Client
              </Button>
            )}
            {canWrite && (
              <Button size="sm" onClick={() => { setFormError(''); setProposalModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Proposal
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
          <button
            onClick={() => setTab('proposals')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'proposals' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Proposals & Quotes
          </button>
          <button
            onClick={() => setTab('clients')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'clients' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Client Directory
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'proposals' ? 'Search proposals…' : 'Search clients…'}
              className={`${inputCls} pl-8 py-1.5 text-xs`}
            />
          </div>
          {tab === 'proposals' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="All">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Under Review">Under Review</option>
              <option value="Accepted">Accepted</option>
              <option value="Rejected">Rejected</option>
              <option value="Expired">Expired</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'proposals' ? (
        filteredProposals.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-6 w-6" />}
            title="No proposals found"
            description="Create a quote linked to an available media site and client alias."
            action={canWrite && <Button size="sm" onClick={() => setProposalModalOpen(true)}>New Proposal</Button>}
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Proposal ID</th>
                    <th className="px-4 py-3">Client Alias</th>
                    <th className="px-4 py-3">Campaign Objective</th>
                    <th className="px-4 py-3">Selected Site</th>
                    <th className="px-4 py-3">Date Range</th>
                    <th className="px-4 py-3 text-right">Rate/Day</th>
                    <th className="px-4 py-3 text-right">Production</th>
                    <th className="px-4 py-3 text-right">Quote Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProposals.map((p) => {
                    const client = clients.find((c) => c.id === p.clientId);
                    const site = sites.find((s) => s.id === p.siteId);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                          <Link to={`/proposals/${p.id}`} className="hover:underline">{p.refCode}</Link>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {client?.alias ?? 'Unknown'}
                        </td>
                        <td className="px-4 py-3 max-w-[240px] truncate text-slate-700 dark:text-slate-300">
                          {p.campaignObjective}
                        </td>
                        <td className="px-4 py-3">
                          {site ? (
                            <Link to={`/sites/${site.id}`} className="hover:text-brand-600">
                              <span className="font-semibold">{site.refCode}</span> · {site.title}
                            </Link>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatDate(p.startDate, settings.rules.dateFormat)} → {formatDate(p.endDate, settings.rules.dateFormat)}
                          <div className="text-[10px] text-slate-400">{p.bookedDays} days</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {formatINR(p.ratePerDay, settings.rules.currencySymbol)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500">
                          {formatINR(p.productionCharge, settings.rules.currencySymbol)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold whitespace-nowrap text-slate-900 dark:text-white">
                          {formatINR(p.totalAmount, settings.rules.currencySymbol)}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1">
                            <Button variant="ghost" size="sm" onClick={() => navigate(`/proposals/${p.id}`)}>
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {canWrite && (
                              <Button variant="ghost" size="sm" onClick={() => duplicateProposal(p.id)} title="Duplicate proposal">
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredClients.map((c) => {
            const pCount = proposals.filter((p) => p.clientId === c.id).length;
            const bCount = bookings.filter((b) => b.clientId === c.id).length;
            return (
              <Card key={c.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] font-semibold text-brand-600">{c.refCode}</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{c.alias}</div>
                    <div className="text-xs text-slate-500">{c.industry} • {c.city}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Demo Alias
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                  <div>Contact: {c.contactLabel}</div>
                  <div>Phone: {c.phoneDemo}</div>
                  <div className="truncate">Email: {c.emailDemo}</div>
                </div>
                <div className="flex items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-slate-500 dark:border-slate-800">
                  <span>{pCount} proposals</span>
                  <span>•</span>
                  <span>{bCount} bookings</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Proposal Modal */}
      <Modal
        open={proposalModalOpen}
        onClose={() => setProposalModalOpen(false)}
        title="Create Campaign Proposal & Quote"
        subtitle="Automatic availability check runs against active bookings and holds."
        size="lg"
      >
        <form onSubmit={handleCreateProposal} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label="Client Alias" required>
              <select
                required
                value={propForm.clientId}
                onChange={(e) => setPropForm({ ...propForm, clientId: e.target.value })}
                className={inputCls}
              >
                {clients.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>{c.refCode} — {c.alias}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Primary Media Site" required>
              <select
                required
                value={propForm.siteId}
                onChange={(e) => handleSiteSelect(e.target.value)}
                className={inputCls}
              >
                {sites.filter((s) => !s.archived).map((s) => (
                  <option key={s.id} value={s.id}>{s.refCode} — {s.title} ({s.dimensions})</option>
                ))}
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Campaign Objective / Title" required>
            <input
              required
              value={propForm.campaignObjective}
              onChange={(e) => setPropForm({ ...propForm, campaignObjective: e.target.value })}
              placeholder="e.g., Summer Retail Launch — Chennai Corridor"
              className={inputCls}
            />
          </FieldLabel>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label="Start Date" required>
              <input
                type="date"
                required
                value={propForm.startDate}
                onChange={(e) => setPropForm({ ...propForm, startDate: e.target.value })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="End Date" required>
              <input
                type="date"
                required
                value={propForm.endDate}
                onChange={(e) => setPropForm({ ...propForm, endDate: e.target.value })}
                className={inputCls}
              />
            </FieldLabel>
          </div>

          {/* Live Availability Feedback */}
          {liveCalc.bookedDays > 0 && (
            <div
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
                liveConflicts.length > 0
                  ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-800'
                  : 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-800'
              }`}
            >
              {liveConflicts.length > 0 ? (
                <>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Conflict warning: {liveConflicts.map((c) => `${c.refCode} (${c.startDate} → ${c.endDate}, ${c.bookingStatus})`).join('; ')}. You can still draft this quote or pick an alternate site below.
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Site appears available for all {liveCalc.bookedDays} days ({propForm.startDate} → {propForm.endDate}).</span>
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FieldLabel label={`Rate / Day (${settings.rules.currencySymbol})`} required>
              <input
                type="number"
                min={0}
                required
                value={propForm.ratePerDay}
                onChange={(e) => setPropForm({ ...propForm, ratePerDay: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Production Charge (${settings.rules.currencySymbol})`}>
              <input
                type="number"
                min={0}
                value={propForm.productionCharge}
                onChange={(e) => setPropForm({ ...propForm, productionCharge: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Discount (${settings.rules.currencySymbol})`}>
              <input
                type="number"
                min={0}
                value={propForm.discount}
                onChange={(e) => setPropForm({ ...propForm, discount: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
          </div>

          <FieldLabel label="Compare Alternate Site (Optional)" hint="Adds a second site line to the Quote Comparison matrix.">
            <select
              value={propForm.altSiteId}
              onChange={(e) => setPropForm({ ...propForm, altSiteId: e.target.value })}
              className={inputCls}
            >
              <option value="">None</option>
              {sites.filter((s) => !s.archived && s.id !== propForm.siteId).map((s) => (
                <option key={s.id} value={s.id}>{s.refCode} — {s.title} ({formatINR(s.ratePerDay, settings.rules.currencySymbol)}/day)</option>
              ))}
            </select>
          </FieldLabel>

          <FieldLabel label="Review / Quote Notes">
            <textarea
              rows={2}
              value={propForm.reviewNotes}
              onChange={(e) => setPropForm({ ...propForm, reviewNotes: e.target.value })}
              placeholder="Terms, lighting notes, optional hold request…"
              className={inputCls}
            />
          </FieldLabel>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 text-xs dark:bg-slate-800/70">
            <div className="space-y-0.5">
              <div className="text-slate-500">
                Base ({liveCalc.bookedDays} days): <strong>{formatINR(liveCalc.baseAmount, settings.rules.currencySymbol)}</strong> + Production: <strong>{formatINR(liveCalc.productionCharge, settings.rules.currencySymbol)}</strong> − Discount: <strong>{formatINR(liveCalc.discount, settings.rules.currencySymbol)}</strong>
              </div>
              <div className="text-[11px] text-slate-400">Excludes GST/tax until invoice generation.</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Quote Total</div>
              <div className="text-lg font-extrabold text-brand-700 dark:text-brand-300">
                {formatINR(liveCalc.totalAmount, settings.rules.currencySymbol)}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProposalModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Proposal</Button>
          </div>
        </form>
      </Modal>

      {/* Add Client Modal */}
      <Modal
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        title="Add Fictional Client Alias"
        subtitle="Use fictional business aliases only; do not enter real personal data."
      >
        <form onSubmit={handleCreateClient} className="space-y-3">
          {formError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <FieldLabel label="Client / Company Alias" required>
            <input required value={clientForm.alias} onChange={(e) => setClientForm({ ...clientForm, alias: e.target.value })} placeholder="e.g., Southern Spice Foods Demo" className={inputCls} />
          </FieldLabel>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label="Contact Label (Alias)">
              <input value={clientForm.contactLabel} onChange={(e) => setClientForm({ ...clientForm, contactLabel: e.target.value })} placeholder="e.g., Ramesh K. (Alias)" className={inputCls} />
            </FieldLabel>
            <FieldLabel label="City">
              <input value={clientForm.city} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Phone (Demo Format)">
              <input value={clientForm.phoneDemo} onChange={(e) => setClientForm({ ...clientForm, phoneDemo: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Industry">
              <select value={clientForm.industry} onChange={(e) => setClientForm({ ...clientForm, industry: e.target.value })} className={inputCls}>
                {settings.dictionaries.industries.map((ind) => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Notes">
            <textarea rows={2} value={clientForm.notes} onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setClientModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add Client</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

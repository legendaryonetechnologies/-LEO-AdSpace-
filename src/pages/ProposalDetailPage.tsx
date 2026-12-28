import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Lock,
  XCircle,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';

export const ProposalDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const proposals = useAdSpaceStore((s) => s.proposals);
  const clients = useAdSpaceStore((s) => s.clients);
  const sites = useAdSpaceStore((s) => s.sites);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const settings = useAdSpaceStore((s) => s.settings);
  const setProposalStatus = useAdSpaceStore((s) => s.setProposalStatus);
  const convertProposalToBooking = useAdSpaceStore((s) => s.convertProposalToBooking);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [err, setErr] = useState('');

  const proposal = proposals.find((p) => p.id === id);
  if (!proposal) {
    return (
      <EmptyState
        icon={<FileSpreadsheet className="h-6 w-6" />}
        title="Proposal not found"
        description="This proposal does not exist in local storage."
        action={<Button onClick={() => navigate('/proposals')}>Back to Proposals</Button>}
      />
    );
  }

  const client = clients.find((c) => c.id === proposal.clientId);
  const site = sites.find((s) => s.id === proposal.siteId);
  const linkedBooking = bookings.find(
    (b) => b.proposalId === proposal.id && b.bookingStatus !== 'Cancelled',
  );
  const canApprove = canPerform(activeRole, 'proposals:approve');
  const canBook = canPerform(activeRole, 'bookings:write');

  const handleConvert = (asHold: boolean) => {
    setErr('');
    const res = convertProposalToBooking(proposal.id, asHold);
    if (!res.ok) {
      setErr(res.error || 'Could not convert proposal.');
      pushToast({ type: 'error', title: 'Conversion blocked', message: res.error });
      return;
    }
    if (res.data) navigate(`/bookings/${res.data.id}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/proposals" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Clients & Proposals
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{proposal.refCode}</span>
      </div>

      <PageHeader
        title={`${proposal.refCode} — ${proposal.campaignObjective}`}
        subtitle={`${client?.alias ?? 'Client'} • ${proposal.bookedDays} days (${formatDate(proposal.startDate, settings.rules.dateFormat)} → ${formatDate(proposal.endDate, settings.rules.dateFormat)})`}
        badge={proposal.status}
        actions={
          <>
            {canApprove && proposal.status !== 'Accepted' && proposal.status !== 'Rejected' && (
              <>
                <Button
                  size="sm"
                  onClick={() => setProposalStatus(proposal.id, 'Accepted', 'Accepted and price snapshot locked locally.')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Accept & Lock Price
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setProposalStatus(proposal.id, 'Rejected', 'Rejected during demo review.')}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </>
            )}
            {canBook && !linkedBooking && proposal.status === 'Accepted' && (
              <>
                <Button size="sm" onClick={() => handleConvert(false)}>
                  <CalendarRange className="h-3.5 w-3.5" /> Confirm Booking
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleConvert(true)}>
                  Place Soft Hold
                </Button>
              </>
            )}
            {linkedBooking && (
              <Button size="sm" variant="secondary" onClick={() => navigate(`/bookings/${linkedBooking.id}`)}>
                Open Booking {linkedBooking.refCode}
              </Button>
            )}
          </>
        }
      />

      {err && (
        <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Quote Breakdown</h2>
              <StatusBadge status={proposal.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Client</div>
                <div className="font-semibold">{client?.alias ?? '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Primary Site</div>
                <Link to={site ? `/sites/${site.id}` : '#'} className="font-semibold text-brand-600 hover:underline">
                  {site ? `${site.refCode} · ${site.title}` : '—'}
                </Link>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Booked Days</div>
                <div className="font-semibold">{proposal.bookedDays} days</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Rate / Day</div>
                <div className="font-semibold">{formatINR(proposal.ratePerDay, settings.rules.currencySymbol)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Production Charge</div>
                <div className="font-semibold">{formatINR(proposal.productionCharge, settings.rules.currencySymbol)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Discount</div>
                <div className="font-semibold text-emerald-600">−{formatINR(proposal.discount, settings.rules.currencySymbol)}</div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500">Total Quoted (Pre-tax)</span>
              <span className="text-xl font-extrabold text-brand-700 dark:text-brand-300">
                {formatINR(proposal.totalAmount, settings.rules.currencySymbol)}
              </span>
            </div>
            {proposal.reviewNotes && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Notes:</strong> {proposal.reviewNotes}
              </div>
            )}
          </Card>

          {/* Quote Comparison Matrix */}
          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Site Quote Comparison</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-2.5">Site</th>
                    <th className="px-4 py-2.5">Dimensions</th>
                    <th className="px-4 py-2.5 text-right">Rate/Day</th>
                    <th className="px-4 py-2.5 text-right">Production</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {proposal.comparisonItems.map((item, idx) => {
                    const s = sites.find((x) => x.id === item.siteId);
                    return (
                      <tr key={item.id} className={idx === 0 ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''}>
                        <td className="px-4 py-2.5 font-semibold">
                          {s ? `${s.refCode} · ${s.title}` : item.siteId}
                          {idx === 0 && (
                            <span className="ml-2 rounded bg-brand-600 px-1.5 py-0.5 text-[9px] font-bold text-white">PRIMARY</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">{s?.dimensions ?? '—'}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(item.ratePerDay, settings.rules.currencySymbol)}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(item.productionCharge, settings.rules.currencySymbol)}</td>
                        <td className="px-4 py-2.5 text-right font-bold">{formatINR(item.lineTotal, settings.rules.currencySymbol)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Accepted Price Snapshot */}
          {proposal.acceptedSnapshot ? (
            <Card className="border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                <Lock className="h-4 w-4" /> Locked Accepted Price Snapshot
              </div>
              <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                Frozen on {formatDateTime(proposal.acceptedSnapshot.acceptedAt)} by {proposal.acceptedSnapshot.acceptedBy}. Future site rate edits will not alter this agreement.
              </p>
              <div className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Site</span>
                  <span className="font-semibold">{proposal.acceptedSnapshot.siteRefCode} ({proposal.acceptedSnapshot.dimensions})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Base ({proposal.acceptedSnapshot.bookedDays} days)</span>
                  <span className="font-semibold">{formatINR(proposal.acceptedSnapshot.baseAmount, settings.rules.currencySymbol)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Production</span>
                  <span className="font-semibold">{formatINR(proposal.acceptedSnapshot.productionCharge, settings.rules.currencySymbol)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Discount</span>
                  <span className="font-semibold">−{formatINR(proposal.acceptedSnapshot.discount, settings.rules.currencySymbol)}</span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-2 text-sm font-extrabold dark:border-emerald-800">
                  <span>Snapshot Total</span>
                  <span>{formatINR(proposal.acceptedSnapshot.totalAmount, settings.rules.currencySymbol)}</span>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="p-5 text-xs text-slate-500">
              Price snapshot will lock automatically when this proposal is accepted.
            </Card>
          )}

          {/* Revision History */}
          <Card>
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-brand-600" />
                Revision History
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {proposal.revisions.map((r) => (
                <div key={r.id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-brand-700 dark:text-brand-300">{r.version}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(r.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{r.summary}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

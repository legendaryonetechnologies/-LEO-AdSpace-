import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  CalendarRange,
  FileSpreadsheet,
  HardHat,
  History,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import { canPerform } from '../lib/permissions';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';

export const SiteDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const sites = useAdSpaceStore((s) => s.sites);
  const proposals = useAdSpaceStore((s) => s.proposals);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const clients = useAdSpaceStore((s) => s.clients);
  const settings = useAdSpaceStore((s) => s.settings);
  const archiveSite = useAdSpaceStore((s) => s.archiveSite);

  const site = sites.find((s) => s.id === id);

  if (!site) {
    return (
      <EmptyState
        icon={<MapPin className="h-6 w-6" />}
        title="Media site not found"
        description="This site ID does not exist in local browser storage."
        action={<Button onClick={() => navigate('/sites')}>Back to Catalogue</Button>}
      />
    );
  }

  const linkedBookings = bookings.filter((b) => b.siteId === site.id);
  const linkedProposals = proposals.filter((p) => p.siteId === site.id);
  const linkedField = fieldRecords.filter((f) => f.siteId === site.id);
  const canArchive = canPerform(activeRole, 'sites:archive');

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/sites" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Media Site Catalogue
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{site.refCode}</span>
      </div>

      <PageHeader
        title={`${site.refCode} — ${site.title}`}
        subtitle={`${site.format} • ${site.locationLabel} • ${site.dimensions}`}
        badge={site.availability}
        actions={
          <>
            {canPerform(activeRole, 'proposals:write') && (
              <Button size="sm" onClick={() => navigate(`/proposals?new=1&site=${site.id}`)}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Quote This Site
              </Button>
            )}
            {canPerform(activeRole, 'bookings:write') && (
              <Button size="sm" variant="outline" onClick={() => navigate(`/bookings?new=1&site=${site.id}`)}>
                <CalendarRange className="h-3.5 w-3.5" /> Reserve Interval
              </Button>
            )}
            {canArchive && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => archiveSite(site.id, !site.archived)}
              >
                {site.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                {site.archived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 overflow-hidden">
          <img src={site.imageRef} alt={site.title} className="aspect-[16/10] w-full object-cover bg-slate-900" />
          <div className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Dimensions</div>
                <div className="font-bold text-slate-900 dark:text-white">{site.dimensions} ({site.widthFt * site.heightFt} sq.ft)</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Illumination</div>
                <div className="font-semibold text-slate-900 dark:text-white">{site.illumination}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Daily Rate</div>
                <div className="text-sm font-extrabold text-brand-700 dark:text-brand-300">
                  {formatINR(site.ratePerDay, settings.rules.currencySymbol)} / day
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Default Production</div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {formatINR(site.productionChargeDefault, settings.rules.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Ownership Label</div>
                <div className="font-medium text-slate-700 dark:text-slate-300">{site.ownershipLabel}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Branch / Zone</div>
                <div className="font-medium text-slate-700 dark:text-slate-300">{site.branch}</div>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Visibility Notes</div>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {site.visibilityNotes || 'No visibility notes documented.'}
              </p>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-7 space-y-5">
          {/* Linked Bookings */}
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <CalendarRange className="h-4 w-4 text-brand-600" />
                Bookings & Holds ({linkedBookings.length})
              </h2>
            </div>
            {linkedBookings.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                No bookings recorded for this site yet.{' '}
                <Link to={`/bookings?new=1&site=${site.id}`} className="font-semibold text-brand-600 hover:underline">
                  Create first booking
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {linkedBookings.map((b) => {
                  const client = clients.find((c) => c.id === b.clientId);
                  return (
                    <Link
                      key={b.id}
                      to={`/bookings/${b.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {b.refCode} · {b.campaignName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {client?.alias ?? 'Client'} • {formatDate(b.startDate, settings.rules.dateFormat)} → {formatDate(b.endDate, settings.rules.dateFormat)}
                        </div>
                      </div>
                      <StatusBadge status={b.bookingStatus} />
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Linked Proposals */}
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <FileSpreadsheet className="h-4 w-4 text-brand-600" />
                Proposals ({linkedProposals.length})
              </h2>
            </div>
            {linkedProposals.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No proposals quote this site yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {linkedProposals.map((p) => (
                  <Link
                    key={p.id}
                    to={`/proposals/${p.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{p.refCode} · {p.campaignObjective}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.bookedDays} days • {formatINR(p.totalAmount, settings.rules.currencySymbol)}
                      </div>
                    </div>
                    <StatusBadge status={p.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Linked Field Records */}
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <HardHat className="h-4 w-4 text-brand-600" />
                Installation & Field Records ({linkedField.length})
              </h2>
            </div>
            {linkedField.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No field visits logged for this site.</div>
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

          {/* Revisions */}
          <Card>
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-brand-600" />
                Specification & Rate Revision History
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {site.revisions.map((r) => (
                <div key={r.id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-brand-700 dark:text-brand-300">{r.version}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(r.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{r.summary}</p>
                  <div className="mt-0.5 text-[10px] text-slate-400">By {r.actor}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

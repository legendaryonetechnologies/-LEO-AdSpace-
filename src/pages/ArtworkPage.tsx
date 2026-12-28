import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Search,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { checkDimensionsMatch } from '../lib/domainRules';
import { canPerform } from '../lib/permissions';
import { formatDate } from '../lib/format';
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

export const ArtworkPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openNewInitially = searchParams.get('new') === '1';
  const presetBookingId = searchParams.get('booking') || '';

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const artworks = useAdSpaceStore((s) => s.artworks);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const sites = useAdSpaceStore((s) => s.sites);
  const settings = useAdSpaceStore((s) => s.settings);
  const createArtwork = useAdSpaceStore((s) => s.createArtwork);

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(openNewInitially);
  const [formError, setFormError] = useState('');

  const defaultBooking =
    bookings.find((b) => b.id === presetBookingId) ??
    bookings.find((b) => !b.archived && b.bookingStatus !== 'Cancelled') ??
    bookings[0];
  const defaultSite = sites.find((s) => s.id === defaultBooking?.siteId);

  const [form, setForm] = useState({
    bookingId: defaultBooking?.id ?? '',
    artworkVersion: 'v1.0',
    fileName: '',
    fileFormat: 'PDF Print Ready',
    dimensions: defaultSite?.dimensions ?? '40 ft × 20 ft',
    localPreviewRef: '',
    reviewNotes: '',
  });

  const canWrite = canPerform(activeRole, 'artwork:write');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artworks.filter((a) => {
      if (a.archived) return false;
      if (statusFilter !== 'All' && a.clientApproval !== statusFilter) return false;
      if (q && !`${a.refCode} ${a.campaignName} ${a.fileName} ${a.artworkVersion} ${a.dimensions}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [artworks, search, statusFilter]);

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError('Preview file must be under 1.5 MB for local browser storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        fileName: f.fileName || file.name,
        localPreviewRef: file.type.startsWith('image/') ? String(reader.result || '') : f.localPreviewRef,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = createArtwork(form);
    if (!res.ok) {
      setFormError(res.error || 'Could not log artwork.');
      return;
    }
    setModalOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      searchParams.delete('booking');
      setSearchParams(searchParams, { replace: true });
    }
    if (res.data) navigate(`/artwork/${res.data.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Artwork & Approval"
        subtitle="Creative version review queue, dimension verification against site specs, and metadata locking."
        badge={`${filtered.length} files`}
        actions={
          canWrite && (
            <Button size="sm" onClick={() => { setFormError(''); setModalOpen(true); }}>
              <Plus className="h-3.5 w-3.5" /> Log Creative Revision
            </Button>
          )
        }
      />

      <DemoNotice text="Local artwork previews and approval locks stay inside your browser. No files are transmitted to external print vendors or clients." />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search artwork ID, campaign, filename…"
              className={`${inputCls} pl-8 py-1.5 text-xs`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Approvals</option>
            <option value="Pending">Pending</option>
            <option value="Changes Requested">Changes Requested</option>
            <option value="Approved">Approved (Locked)</option>
            <option value="Rejected">Rejected</option>
          </select>
          <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button onClick={() => setViewMode('cards')} className={`rounded-md p-1.5 ${viewMode === 'cards' ? 'bg-white text-brand-600 shadow-xs dark:bg-slate-900' : 'text-slate-500'}`} aria-label="Card view">
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => setViewMode('table')} className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-brand-600 shadow-xs dark:bg-slate-900' : 'text-slate-500'}`} aria-label="Table view">
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-6 w-6" />}
          title="No artwork records found"
          description="Log a creative file revision linked to a campaign booking."
          action={canWrite && <Button size="sm" onClick={() => setModalOpen(true)}>Log Creative</Button>}
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((a) => {
            const dimOk = checkDimensionsMatch(a.dimensions, a.expectedDimensions);
            return (
              <Card key={a.id} className="overflow-hidden flex flex-col hover:border-brand-300 transition dark:hover:border-brand-700">
                <Link to={`/artwork/${a.id}`} className="relative block aspect-[16/8] bg-slate-900 overflow-hidden">
                  <img src={a.localPreviewRef} alt={a.fileName} className="h-full w-full object-cover" />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="rounded bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-white">{a.refCode} · {a.artworkVersion}</span>
                    {a.locked && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Lock className="h-2.5 w-2.5" /> Locked
                      </span>
                    )}
                  </div>
                  <div className="absolute top-2.5 right-2.5">
                    <StatusBadge status={a.clientApproval} />
                  </div>
                </Link>
                <div className="p-4 flex flex-1 flex-col gap-2 text-xs">
                  <Link to={`/artwork/${a.id}`} className="text-sm font-bold text-slate-900 hover:text-brand-600 dark:text-white">
                    {a.campaignName}
                  </Link>
                  <div className="truncate font-mono text-[11px] text-slate-500">{a.fileName}</div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/60">
                    <span>Size: <strong>{a.dimensions}</strong></span>
                    {!dimOk ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600">
                        <AlertTriangle className="h-3 w-3" /> Exp: {a.expectedDimensions}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-emerald-600">Spec Match</span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-slate-500">{a.reviewNotes || 'No review notes.'}</p>
                  <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <span className="text-[11px] text-slate-400">
                      {a.approvedDate ? `Approved ${formatDate(a.approvedDate, settings.rules.dateFormat)}` : `Updated ${formatDate(a.updatedAt, settings.rules.dateFormat)}`}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/artwork/${a.id}`)}>
                      <Eye className="h-3.5 w-3.5" /> Review
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Artwork ID</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Version / File</th>
                  <th className="px-4 py-3">Dimensions</th>
                  <th className="px-4 py-3">Review Notes</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                      <Link to={`/artwork/${a.id}`} className="hover:underline">{a.refCode}</Link>
                    </td>
                    <td className="px-4 py-3 font-medium">{a.campaignName}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{a.artworkVersion} {a.locked && '🔒'}</div>
                      <div className="font-mono text-[10px] text-slate-500">{a.fileName}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {a.dimensions}
                      {!checkDimensionsMatch(a.dimensions, a.expectedDimensions) && (
                        <div className="text-[10px] font-semibold text-rose-600">Exp: {a.expectedDimensions}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[200px] truncate text-slate-500">{a.reviewNotes}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.clientApproval} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(a.updatedAt, settings.rules.dateFormat)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/artwork/${a.id}`)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Artwork Revision" size="md">
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <FieldLabel label="Campaign Booking" required>
            <select
              required
              value={form.bookingId}
              onChange={(e) => {
                const bk = bookings.find((b) => b.id === e.target.value);
                const st = sites.find((s) => s.id === bk?.siteId);
                setForm({ ...form, bookingId: e.target.value, dimensions: st?.dimensions ?? form.dimensions });
              }}
              className={inputCls}
            >
              {bookings.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>{b.refCode} — {b.campaignName}</option>
              ))}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="Artwork Version" required>
              <input required value={form.artworkVersion} onChange={(e) => setForm({ ...form, artworkVersion: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="File Format">
              <select value={form.fileFormat} onChange={(e) => setForm({ ...form, fileFormat: e.target.value })} className={inputCls}>
                <option>PDF Print Ready</option>
                <option>TIFF Large Format</option>
                <option>PNG Keyframe</option>
                <option>EPS Vector</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="File Name" required>
              <input required value={form.fileName} onChange={(e) => setForm({ ...form, fileName: e.target.value })} placeholder="campaign_40x20_v1.pdf" className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Dimensions" required>
              <input required value={form.dimensions} onChange={(e) => setForm({ ...form, dimensions: e.target.value })} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Local Preview Upload (Optional)" hint="Image preview saved locally in browser; otherwise a demo proof sheet is generated.">
            <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e.target.files?.[0])} className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700" />
          </FieldLabel>
          <FieldLabel label="Review Notes">
            <textarea rows={2} value={form.reviewNotes} onChange={(e) => setForm({ ...form, reviewNotes: e.target.value })} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Log Artwork</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

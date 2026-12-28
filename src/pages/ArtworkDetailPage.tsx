import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  Image as ImageIcon,
  Lock,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { checkDimensionsMatch } from '../lib/domainRules';
import { canPerform } from '../lib/permissions';
import { formatDate, formatDateTime } from '../lib/format';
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

export const ArtworkDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const artworks = useAdSpaceStore((s) => s.artworks);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const sites = useAdSpaceStore((s) => s.sites);
  const settings = useAdSpaceStore((s) => s.settings);
  const reviewArtwork = useAdSpaceStore((s) => s.reviewArtwork);
  const reviseArtwork = useAdSpaceStore((s) => s.reviseArtwork);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const artwork = artworks.find((a) => a.id === id);
  const [reviewNote, setReviewNote] = useState(artwork?.reviewNotes ?? '');
  const [actionErr, setActionErr] = useState('');
  const [revModalOpen, setRevModalOpen] = useState(false);
  const [revForm, setRevForm] = useState({
    artworkVersion: artwork ? `v${artwork.versionHistory.length + 2}.0` : 'v2.0',
    fileName: artwork?.fileName ?? '',
    fileFormat: artwork?.fileFormat ?? 'PDF Print Ready',
    dimensions: artwork?.expectedDimensions ?? '',
    reviewNotes: '',
  });

  if (!artwork) {
    return (
      <EmptyState
        icon={<ImageIcon className="h-6 w-6" />}
        title="Artwork record not found"
        description="This artwork does not exist in local storage."
        action={<Button onClick={() => navigate('/artwork')}>Back to Artwork</Button>}
      />
    );
  }

  const booking = bookings.find((b) => b.id === artwork.bookingId);
  const site = sites.find((s) => s.id === artwork.siteId);
  const dimMatch = checkDimensionsMatch(artwork.dimensions, artwork.expectedDimensions);
  const canApprove = canPerform(activeRole, 'artwork:approve');
  const canWrite = canPerform(activeRole, 'artwork:write');

  const handleReview = (status: 'Approved' | 'Changes Requested' | 'Rejected') => {
    setActionErr('');
    const res = reviewArtwork(artwork.id, status, reviewNote || `Marked ${status} locally.`);
    if (!res.ok) {
      setActionErr(res.error || 'Review action blocked.');
      pushToast({ type: 'error', title: 'Review blocked', message: res.error });
    }
  };

  const handleRevise = (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    const res = reviseArtwork(artwork.id, revForm);
    if (!res.ok) {
      setActionErr(res.error || 'Could not submit revision.');
      return;
    }
    setRevModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/artwork" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Artwork & Approval
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{artwork.refCode}</span>
      </div>

      <PageHeader
        title={`${artwork.refCode} — ${artwork.campaignName}`}
        subtitle={`Version ${artwork.artworkVersion} • ${artwork.fileName} • ${artwork.fileFormat}`}
        badge={artwork.locked ? 'Approved & Locked' : artwork.clientApproval}
        actions={
          <>
            {canWrite && !artwork.locked && (
              <Button size="sm" variant="outline" onClick={() => setRevModalOpen(true)}>
                <Upload className="h-3.5 w-3.5" /> Upload Revision
              </Button>
            )}
            {booking && (
              <Button size="sm" variant="ghost" onClick={() => navigate(`/bookings/${booking.id}`)}>
                Booking {booking.refCode}
              </Button>
            )}
          </>
        }
      />

      {actionErr && (
        <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
          {actionErr}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7 overflow-hidden">
          <img src={artwork.localPreviewRef} alt={artwork.fileName} className="w-full max-h-[380px] object-contain bg-slate-900" />
          <div className="p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">File Reference</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white">{artwork.fileName}</div>
              </div>
              <StatusBadge status={artwork.clientApproval} />
            </div>
            <div className={`flex items-center gap-2 rounded-lg px-3 py-2 font-medium ring-1 ${
              dimMatch
                ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-800'
                : 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-800'
            }`}>
              {dimMatch ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              <span>
                {dimMatch
                  ? `Dimensions match ${site?.refCode ?? 'site'} (${artwork.dimensions}).`
                  : `Dimension mismatch! File is ${artwork.dimensions}, site requires ${artwork.expectedDimensions}.`}
              </span>
            </div>
            {artwork.locked && (
              <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Lock className="h-4 w-4 text-emerald-600" />
                Accepted file metadata locked on {formatDate(artwork.approvedDate, settings.rules.dateFormat)} by {artwork.approvedBy}.
              </div>
            )}
          </div>
        </Card>

        <div className="lg:col-span-5 space-y-5">
          {!artwork.locked && canApprove && (
            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Simulated Review Decision</h2>
              <FieldLabel label="Review Notes">
                <textarea rows={3} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Record approval or revision feedback…" className={inputCls} />
              </FieldLabel>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => handleReview('Approved')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Lock
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleReview('Changes Requested')}>
                  Request Changes
                </Button>
                <Button size="sm" variant="danger" onClick={() => handleReview('Rejected')}>
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </div>
            </Card>
          )}

          <Card>
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-brand-600" /> Version History ({artwork.versionHistory.length + 1})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="px-5 py-3 bg-brand-50/40 dark:bg-brand-950/20">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-brand-700 dark:text-brand-300">{artwork.artworkVersion} (Current)</span>
                  <StatusBadge status={artwork.clientApproval} />
                </div>
                <div className="font-mono text-[10px] text-slate-500 mt-0.5">{artwork.fileName} • {artwork.dimensions}</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{artwork.reviewNotes}</p>
              </div>
              {artwork.versionHistory.map((v) => (
                <div key={v.id} className="px-5 py-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{v.version}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(v.updatedAt)}</span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">{v.fileName} • {v.dimensions}</div>
                  <p className="mt-1 text-slate-500">{v.reviewNotes}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal open={revModalOpen} onClose={() => setRevModalOpen(false)} title="Submit Revised Artwork Version" size="md">
        <form onSubmit={handleRevise} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="New Version" required>
              <input required value={revForm.artworkVersion} onChange={(e) => setRevForm({ ...revForm, artworkVersion: e.target.value })} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Dimensions" required>
              <input required value={revForm.dimensions} onChange={(e) => setRevForm({ ...revForm, dimensions: e.target.value })} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="File Name" required>
            <input required value={revForm.fileName} onChange={(e) => setRevForm({ ...revForm, fileName: e.target.value })} className={inputCls} />
          </FieldLabel>
          <FieldLabel label="Revision Summary" required>
            <textarea rows={2} required value={revForm.reviewNotes} onChange={(e) => setRevForm({ ...revForm, reviewNotes: e.target.value })} placeholder="Corrected canvas size to match site specification…" className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRevModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Revision</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

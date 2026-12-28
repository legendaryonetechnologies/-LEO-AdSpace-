import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, HardHat, Save } from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { formatDate, formatDateTime } from '../lib/format';
import type { FieldTaskStatus } from '../types/domain';
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  FieldLabel,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export const InstallationDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const sites = useAdSpaceStore((s) => s.sites);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const settings = useAdSpaceStore((s) => s.settings);
  const updateFieldRecord = useAdSpaceStore((s) => s.updateFieldRecord);
  const createRemovalFromInstallation = useAdSpaceStore((s) => s.createRemovalFromInstallation);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const record = fieldRecords.find((f) => f.id === id);
  const [status, setStatus] = useState<FieldTaskStatus>(record?.status ?? 'Scheduled');
  const [proofLabel, setProofLabel] = useState(record?.proofFileLabel ?? '');
  const [proofRef, setProofRef] = useState(record?.proofFileRef ?? '');
  const [issueNote, setIssueNote] = useState(record?.issueNote ?? '');
  const [notes, setNotes] = useState(record?.notes ?? '');

  if (!record) {
    return (
      <EmptyState
        icon={<HardHat className="h-6 w-6" />}
        title="Field record not found"
        description="This record does not exist in local storage."
        action={<Button onClick={() => navigate('/installations')}>Back to Field Records</Button>}
      />
    );
  }

  const site = sites.find((s) => s.id === record.siteId);
  const booking = bookings.find((b) => b.id === record.bookingId);
  const linkedRemoval = record.removalTaskId ? fieldRecords.find((f) => f.id === record.removalTaskId) : undefined;
  const linkedInstall = record.linkedInstallationId ? fieldRecords.find((f) => f.id === record.linkedInstallationId) : undefined;
  const canWrite = canPerform(activeRole, 'installations:write');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateFieldRecord(record.id, {
      status,
      proofFileLabel: proofLabel,
      proofFileRef: proofRef,
      issueNote,
      notes,
    });
  };

  const handleProofUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      pushToast({ type: 'error', title: 'File too large', message: 'Keep demo proof images under 1.5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofLabel(file.name);
      if (file.type.startsWith('image/')) setProofRef(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleCreateRemoval = () => {
    const removalDate = booking?.removalDate ?? record.visitDate;
    const res = createRemovalFromInstallation(record.id, removalDate);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Could not create removal', message: res.error });
      return;
    }
    if (res.data) navigate(`/installations/${res.data.id}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/installations" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Installation & Field Records
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">{record.refCode}</span>
      </div>

      <PageHeader
        title={`${record.refCode} — ${record.taskType}`}
        subtitle={`${record.campaignName} • ${record.assignedWorker} • Visit ${formatDate(record.visitDate, settings.rules.dateFormat)}`}
        badge={record.status}
        actions={
          <>
            {canWrite && record.taskType === 'Installation' && !linkedRemoval && (
              <Button size="sm" onClick={handleCreateRemoval}>
                <CalendarPlus className="h-3.5 w-3.5" /> Schedule Removal Task
              </Button>
            )}
            {linkedRemoval && (
              <Button size="sm" variant="outline" onClick={() => navigate(`/installations/${linkedRemoval.id}`)}>
                Removal {linkedRemoval.refCode}
              </Button>
            )}
            {linkedInstall && (
              <Button size="sm" variant="outline" onClick={() => navigate(`/installations/${linkedInstall.id}`)}>
                Installation {linkedInstall.refCode}
              </Button>
            )}
          </>
        }
      />

      <DemoNotice text="Local manual documentation record only. No live GPS coordinates, timestamps, or verified physical proof claims are asserted." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Task Summary</h2>
            <StatusBadge status={record.status} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">Site</div>
              <Link to={site ? `/sites/${site.id}` : '#'} className="font-semibold text-brand-600 hover:underline">
                {site ? `${site.refCode} · ${site.title}` : '—'}
              </Link>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">Booking</div>
              <Link to={booking ? `/bookings/${booking.id}` : '#'} className="font-semibold text-brand-600 hover:underline">
                {booking?.refCode ?? '—'}
              </Link>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">Worker (Demo)</div>
              <div>{record.assignedWorker}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">Last Updated</div>
              <div>{formatDateTime(record.updatedAt)}</div>
            </div>
          </div>
          {proofRef ? (
            <div className="pt-2">
              <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">Local Proof Preview ({proofLabel})</div>
              <img src={proofRef} alt={proofLabel} className="w-full rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-slate-400 dark:border-slate-700">
              {proofLabel ? `Text reference: ${proofLabel}` : 'No proof image attached yet.'}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7 p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Update Field Documentation</h2>
          <form onSubmit={handleSave} className="space-y-3">
            <FieldLabel label="Task Status">
              <select disabled={!canWrite} value={status} onChange={(e) => setStatus(e.target.value as FieldTaskStatus)} className={inputCls}>
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Documented">Documented</option>
                <option value="Issue Flagged">Issue Flagged</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Local Proof File Reference">
              <input disabled={!canWrite} value={proofLabel} onChange={(e) => setProofLabel(e.target.value)} placeholder="filename-proof-demo.jpg" className={inputCls} />
            </FieldLabel>
            {canWrite && (
              <FieldLabel label="Upload Local Proof Image (Browser Only)">
                <input type="file" accept="image/*" onChange={(e) => handleProofUpload(e.target.files?.[0])} className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700" />
              </FieldLabel>
            )}
            <FieldLabel label="Issue / Exception Note">
              <textarea disabled={!canWrite} rows={2} value={issueNote} onChange={(e) => setIssueNote(e.target.value)} placeholder="Document lighting, vinyl tear, or access delays…" className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Field Notes">
              <textarea disabled={!canWrite} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </FieldLabel>
            {canWrite && (
              <div className="flex justify-end pt-2">
                <Button type="submit">
                  <Save className="h-3.5 w-3.5" /> Save Documentation
                </Button>
              </div>
            )}
          </form>
        </Card>
      </div>
    </div>
  );
};

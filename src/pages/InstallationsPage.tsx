import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  HardHat,
  KanbanSquare,
  List,
  Plus,
  Search,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { canPerform } from '../lib/permissions';
import { formatDate } from '../lib/format';
import type { FieldRecord, FieldTaskStatus } from '../types/domain';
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

const BOARD_COLS: FieldTaskStatus[] = [
  'Scheduled',
  'In Progress',
  'Documented',
  'Issue Flagged',
  'Completed',
];

export const InstallationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openNewInitially = searchParams.get('new') === '1';
  const presetBookingId = searchParams.get('booking') || '';

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const sites = useAdSpaceStore((s) => s.sites);
  const settings = useAdSpaceStore((s) => s.settings);
  const createFieldRecord = useAdSpaceStore((s) => s.createFieldRecord);

  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(openNewInitially);
  const [formError, setFormError] = useState('');

  const defaultBooking =
    bookings.find((b) => b.id === presetBookingId) ??
    bookings.find((b) => !b.archived) ??
    bookings[0];

  const [form, setForm] = useState({
    bookingId: defaultBooking?.id ?? '',
    taskType: 'Installation' as FieldRecord['taskType'],
    assignedWorker: settings.dictionaries.fieldWorkers[0] ?? 'Karthik S. (Field Demo)',
    visitDate: '2026-12-30',
    status: 'Scheduled' as FieldTaskStatus,
    proofFileLabel: '',
    issueNote: '',
    notes: '',
  });

  const canWrite = canPerform(activeRole, 'installations:write');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fieldRecords.filter((f) => {
      if (f.archived) return false;
      if (typeFilter !== 'All' && f.taskType !== typeFilter) return false;
      if (q && !`${f.refCode} ${f.campaignName} ${f.assignedWorker} ${f.issueNote} ${f.taskType}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [fieldRecords, search, typeFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const bk = bookings.find((b) => b.id === form.bookingId);
    if (!bk) {
      setFormError('Select a valid booking.');
      return;
    }
    const res = createFieldRecord({
      siteId: bk.siteId,
      bookingId: bk.id,
      campaignName: bk.campaignName,
      taskType: form.taskType,
      assignedWorker: form.assignedWorker,
      visitDate: form.visitDate,
      status: form.status,
      proofFileLabel: form.proofFileLabel,
      issueNote: form.issueNote,
      notes: form.notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not create task.');
      return;
    }
    setModalOpen(false);
    if (searchParams.get('new')) {
      searchParams.delete('new');
      searchParams.delete('booking');
      setSearchParams(searchParams, { replace: true });
    }
    if (res.data) navigate(`/installations/${res.data.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Installation & Field Records"
        subtitle="Record installation, inspection, and removal documentation with local proof file references."
        badge={`${filtered.length} tasks`}
        actions={
          canWrite && (
            <Button size="sm" onClick={() => { setFormError(''); setModalOpen(true); }}>
              <Plus className="h-3.5 w-3.5" /> Log Field Task
            </Button>
          )
        }
      />

      <DemoNotice text="Documentation record only — no physical installation guidance, GPS geo-verification, or live field crew tracking is performed." />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task ID, campaign, worker, issue note…"
              className={`${inputCls} pl-8 py-1.5 text-xs`}
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Task Types</option>
            <option value="Installation">Installation</option>
            <option value="Inspection">Inspection</option>
            <option value="Removal">Removal</option>
            <option value="Rectification">Rectification</option>
          </select>
          <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button onClick={() => setViewMode('board')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${viewMode === 'board' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-500'}`}>
              <KanbanSquare className="h-3.5 w-3.5" /> Board
            </button>
            <button onClick={() => setViewMode('table')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${viewMode === 'table' ? 'bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300' : 'text-slate-500'}`}>
              <List className="h-3.5 w-3.5" /> Table
            </button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<HardHat className="h-6 w-6" />}
          title="No field records match your filters"
          description="Create an installation, inspection, or removal documentation record."
          action={canWrite && <Button size="sm" onClick={() => setModalOpen(true)}>Log Field Task</Button>}
        />
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {BOARD_COLS.map((col) => {
            const colItems = filtered.filter((f) => f.status === col);
            return (
              <div key={col} className="flex flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">{col}</span>
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300">{colItems.length}</span>
                </div>
                <div className="space-y-2 flex-1">
                  {colItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 px-2 py-4 text-center text-[10px] text-slate-400 dark:border-slate-700">Empty</div>
                  ) : (
                    colItems.map((f) => {
                      const s = sites.find((x) => x.id === f.siteId);
                      return (
                        <Link
                          key={f.id}
                          to={`/installations/${f.id}`}
                          className="block rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-xs transition hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[10px] font-bold text-brand-600 dark:text-brand-400">{f.refCode}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{f.taskType}</span>
                          </div>
                          <div className="mt-1 font-semibold text-slate-900 dark:text-white line-clamp-2">{f.campaignName}</div>
                          <div className="mt-1 text-[10px] text-slate-500">{s?.refCode ?? 'Site'} • {formatDate(f.visitDate, settings.rules.dateFormat)}</div>
                          <div className="mt-1 truncate text-[10px] text-slate-400">{f.assignedWorker}</div>
                          {f.issueNote && (
                            <div className="mt-1.5 rounded bg-rose-50 px-1.5 py-1 text-[10px] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 line-clamp-2">
                              {f.issueNote}
                            </div>
                          )}
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Task ID</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Worker (Demo)</th>
                  <th className="px-4 py-3">Visit Date</th>
                  <th className="px-4 py-3">Proof Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((f) => {
                  const s = sites.find((x) => x.id === f.siteId);
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                        <Link to={`/installations/${f.id}`} className="hover:underline">{f.refCode}</Link>
                      </td>
                      <td className="px-4 py-3">{s ? `${s.refCode} · ${s.title}` : '—'}</td>
                      <td className="px-4 py-3 font-medium">{f.campaignName}</td>
                      <td className="px-4 py-3">{f.taskType}</td>
                      <td className="px-4 py-3 text-slate-500">{f.assignedWorker}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(f.visitDate, settings.rules.dateFormat)}</td>
                      <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{f.proofFileLabel || 'Pending'}</td>
                      <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/installations/${f.id}`)}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Installation / Field Task" size="md">
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <FieldLabel label="Campaign Booking" required>
            <select required value={form.bookingId} onChange={(e) => setForm({ ...form, bookingId: e.target.value })} className={inputCls}>
              {bookings.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>{b.refCode} — {b.campaignName}</option>
              ))}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="Task Type" required>
              <select value={form.taskType} onChange={(e) => setForm({ ...form, taskType: e.target.value as FieldRecord['taskType'] })} className={inputCls}>
                <option value="Installation">Installation</option>
                <option value="Inspection">Inspection</option>
                <option value="Removal">Removal</option>
                <option value="Rectification">Rectification</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Visit Date" required>
              <input type="date" required value={form.visitDate} onChange={(e) => setForm({ ...form, visitDate: e.target.value })} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="Assigned Worker (Demo)">
              <select value={form.assignedWorker} onChange={(e) => setForm({ ...form, assignedWorker: e.target.value })} className={inputCls}>
                {settings.dictionaries.fieldWorkers.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Initial Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FieldTaskStatus })} className={inputCls}>
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Documented">Documented</option>
                <option value="Issue Flagged">Issue Flagged</option>
                <option value="Completed">Completed</option>
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Local Proof File Reference">
            <input value={form.proofFileLabel} onChange={(e) => setForm({ ...form, proofFileLabel: e.target.value })} placeholder="e.g., site01-install-note.jpg (local ref only)" className={inputCls} />
          </FieldLabel>
          <FieldLabel label="Issue Note (if any)">
            <textarea rows={2} value={form.issueNote} onChange={(e) => setForm({ ...form, issueNote: e.target.value })} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  RotateCcw,
  Save,
  Shield,
  Upload,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import { ROLES, canPerform } from '../lib/permissions';
import { exportJSON } from '../lib/exportUtils';
import { validateDatabaseIntegrity, type IntegrityValidationResult } from '../lib/domainRules';
import { formatDateTime } from '../lib/format';
import {
  Button,
  Card,
  ConfirmDialog,
  DemoNotice,
  FieldLabel,
  PageHeader,
  inputCls,
} from '../components/ui/Primitives';

type SettingsTab = 'profile' | 'rules' | 'roles' | 'backup' | 'activity';

export const SettingsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SettingsTab) || 'profile';

  const state = useAdSpaceStore();
  const { settings, activeRole, auditLog, updateSettings, restoreDatabase, resetDemoData, pushToast } = state;
  const canManage = canPerform(activeRole, 'settings:manage');

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [profileForm, setProfileForm] = useState({
    companyName: settings.companyName,
    addressLine: settings.addressLine,
    cityState: settings.cityState,
    phoneDemo: settings.phoneDemo,
    emailDemo: settings.emailDemo,
    gstLabelDemo: settings.gstLabelDemo,
    invoiceFooterNote: settings.invoiceFooterNote,
    printShowLogo: settings.printShowLogo,
  });

  const [rulesForm, setRulesForm] = useState({ ...settings.rules });
  const [numForm, setNumForm] = useState({ ...settings.numbering });

  const [importPreview, setImportPreview] = useState<{
    data: unknown;
    result: IntegrityValidationResult;
    fileName: string;
  } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(profileForm);
  };

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ rules: rulesForm, numbering: numForm });
  };

  const handleExportBackup = () => {
    const snapshot = {
      schemaVersion: state.schemaVersion,
      initializedAt: state.initializedAt,
      lastUpdatedAt: state.lastUpdatedAt,
      activeRole: state.activeRole,
      sites: state.sites,
      clients: state.clients,
      proposals: state.proposals,
      bookings: state.bookings,
      artworks: state.artworks,
      fieldRecords: state.fieldRecords,
      invoices: state.invoices,
      payments: state.payments,
      auditLog: state.auditLog,
      notifications: state.notifications,
      settings: state.settings,
    };
    exportJSON(`leo-adspace-backup-${new Date().toISOString().slice(0, 10)}.json`, snapshot);
    pushToast({ type: 'success', title: 'JSON backup exported' });
  };

  const handleFileImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const result = validateDatabaseIntegrity(parsed);
        setImportPreview({ data: parsed, result, fileName: file.name });
      } catch {
        setImportPreview({
          data: null,
          fileName: file.name,
          result: {
            valid: false,
            errors: ['Selected file is not valid JSON.'],
            warnings: [],
            summary: { sites: 0, clients: 0, proposals: 0, bookings: 0, artworks: 0, fieldRecords: 0, invoices: 0, payments: 0 },
          },
        });
      }
    };
    reader.readAsText(file);
  };

  const confirmRestore = () => {
    if (!importPreview?.result.valid || !importPreview.data) return;
    const res = restoreDatabase(importPreview.data);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Restore failed', message: res.error });
    } else {
      setImportPreview(null);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'profile', label: 'Business Profile' },
    { id: 'rules', label: 'Rules & Numbering' },
    { id: 'roles', label: 'Role Matrix' },
    { id: 'backup', label: 'Backup & Reset' },
    { id: 'activity', label: 'Activity History' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Administration"
        subtitle="Company branding, demo business rules, role permission matrix, local JSON backup/restore, and audit log."
      />

      <DemoNotice text="All configuration and permissions are simulated frontend-only settings stored in your browser. Not production-grade security or authentication." />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-brand-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Business Profile & Print Settings</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FieldLabel label="Company Display Name (Demo)">
                <input disabled={!canManage} value={profileForm.companyName} onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Tax / GST Label (Demo)">
                <input disabled={!canManage} value={profileForm.gstLabelDemo} onChange={(e) => setProfileForm({ ...profileForm, gstLabelDemo: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Address Line">
                <input disabled={!canManage} value={profileForm.addressLine} onChange={(e) => setProfileForm({ ...profileForm, addressLine: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="City & State">
                <input disabled={!canManage} value={profileForm.cityState} onChange={(e) => setProfileForm({ ...profileForm, cityState: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Phone (Demo)">
                <input disabled={!canManage} value={profileForm.phoneDemo} onChange={(e) => setProfileForm({ ...profileForm, phoneDemo: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Email (Demo)">
                <input disabled={!canManage} value={profileForm.emailDemo} onChange={(e) => setProfileForm({ ...profileForm, emailDemo: e.target.value })} className={inputCls} />
              </FieldLabel>
            </div>
            <FieldLabel label="Printable Invoice Footer Disclaimer">
              <textarea disabled={!canManage} rows={2} value={profileForm.invoiceFooterNote} onChange={(e) => setProfileForm({ ...profileForm, invoiceFooterNote: e.target.value })} className={inputCls} />
            </FieldLabel>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={profileForm.printShowLogo}
                onChange={(e) => setProfileForm({ ...profileForm, printShowLogo: e.target.checked })}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Include official Legendary One logo in printable invoices
            </label>
            {canManage && (
              <div className="flex justify-end">
                <Button type="submit" size="sm"><Save className="h-3.5 w-3.5" /> Save Profile</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5">
          <form onSubmit={handleSaveRules} className="space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Workflow Rules & Reference Numbering</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FieldLabel label="Default Demo Tax (%)">
                <input disabled={!canManage} type="number" min={0} max={50} value={rulesForm.defaultTaxPercent} onChange={(e) => setRulesForm({ ...rulesForm, defaultTaxPercent: Number(e.target.value) })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Default Hold Duration (Days)">
                <input disabled={!canManage} type="number" min={1} max={30} value={rulesForm.holdDurationDays} onChange={(e) => setRulesForm({ ...rulesForm, holdDurationDays: Number(e.target.value) })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Payment Due Window (Days)">
                <input disabled={!canManage} type="number" min={1} max={90} value={rulesForm.defaultPaymentDueDays} onChange={(e) => setRulesForm({ ...rulesForm, defaultPaymentDueDays: Number(e.target.value) })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Currency Symbol">
                <input disabled={!canManage} value={rulesForm.currencySymbol} onChange={(e) => setRulesForm({ ...rulesForm, currencySymbol: e.target.value })} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Date Display Format">
                <select disabled={!canManage} value={rulesForm.dateFormat} onChange={(e) => setRulesForm({ ...rulesForm, dateFormat: e.target.value as typeof rulesForm.dateFormat })} className={inputCls}>
                  <option value="dd MMM yyyy">dd MMM yyyy (28 Dec 2026)</option>
                  <option value="dd/MM/yyyy">dd/MM/yyyy (28/12/2026)</option>
                  <option value="yyyy-MM-dd">yyyy-MM-dd (2026-12-28)</option>
                </select>
              </FieldLabel>
              <FieldLabel label="Site Ref Prefix">
                <input disabled={!canManage} value={numForm.sitePrefix} onChange={(e) => setNumForm({ ...numForm, sitePrefix: e.target.value.toUpperCase() })} className={inputCls} />
              </FieldLabel>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={rulesForm.requireApprovedArtworkBeforeActive}
                onChange={(e) => setRulesForm({ ...rulesForm, requireApprovedArtworkBeforeActive: e.target.checked })}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Enforce approved &amp; locked artwork revision before a booking can transition to Active
            </label>
            {canManage && (
              <div className="flex justify-end">
                <Button type="submit" size="sm"><Save className="h-3.5 w-3.5" /> Save Rules</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Shield className="h-4 w-4 text-brand-600" /> Simulated Frontend Role Permission Matrix
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Capability</th>
                  {ROLES.map((r) => (
                    <th key={r.id} className="px-3 py-3 text-center">{r.shortLabel}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  { label: 'Sites Read', action: 'sites:read' as const },
                  { label: 'Sites Write / Edit', action: 'sites:write' as const },
                  { label: 'Proposals Write', action: 'proposals:write' as const },
                  { label: 'Proposals Approve', action: 'proposals:approve' as const },
                  { label: 'Bookings Write', action: 'bookings:write' as const },
                  { label: 'Bookings Cancel', action: 'bookings:cancel' as const },
                  { label: 'Artwork Approve & Lock', action: 'artwork:approve' as const },
                  { label: 'Field Records Write', action: 'installations:write' as const },
                  { label: 'Billing & Payments Write', action: 'billing:write' as const },
                  { label: 'Invoice Void / Reverse', action: 'billing:reverse' as const },
                  { label: 'Reports Export', action: 'reports:export' as const },
                  { label: 'Settings Manage', action: 'settings:manage' as const },
                ].map((row) => (
                  <tr key={row.action}>
                    <td className="px-4 py-2.5 font-medium">{row.label}</td>
                    {ROLES.map((r) => (
                      <td key={r.id} className="px-3 py-2.5 text-center">
                        {canPerform(r.id, row.action) ? (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">✓</span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Export JSON Backup</h2>
            <p className="text-xs text-slate-500">
              Download the complete LEO AdSpace localStorage dataset including sites, proposals, bookings, artwork metadata, field records, invoices, payments, and settings.
            </p>
            <Button size="sm" onClick={handleExportBackup}>
              <Download className="h-3.5 w-3.5" /> Download Backup (.json)
            </Button>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-800 space-y-2">
              <h3 className="text-sm font-bold text-rose-600">Reset Demo Data</h3>
              <p className="text-xs text-slate-500">
                Overwrites all local edits with the default Tamil Nadu seed dataset. Export a backup first if you want to keep changes.
              </p>
              <Button size="sm" variant="danger" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Validated Restore / Import</h2>
            <p className="text-xs text-slate-500">
              Schema, duplicate reference codes, and foreign-key relationships are validated before replacing local data. Invalid backups are rejected safely.
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" /> Select Backup JSON
              <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => handleFileImport(e.target.files?.[0])} />
            </label>

            {importPreview && (
              <div className={`rounded-lg p-3 text-xs ring-1 space-y-2 ${
                importPreview.result.valid
                  ? 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200 dark:ring-emerald-800'
                  : 'bg-rose-50 text-rose-900 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200 dark:ring-rose-800'
              }`}>
                <div className="flex items-center gap-1.5 font-bold">
                  {importPreview.result.valid ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  {importPreview.fileName} — {importPreview.result.valid ? 'Validation Passed' : 'Validation Failed'}
                </div>
                <div className="text-[11px]">
                  Sites: {importPreview.result.summary.sites} • Bookings: {importPreview.result.summary.bookings} • Proposals: {importPreview.result.summary.proposals} • Invoices: {importPreview.result.summary.invoices}
                </div>
                {importPreview.result.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                    {importPreview.result.errors.slice(0, 6).map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                )}
                <div className="flex gap-2 pt-1">
                  {importPreview.result.valid && (
                    <Button size="sm" onClick={confirmRestore}>Confirm Restore</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setImportPreview(null)}>Dismiss</Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'activity' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-brand-600" /> Audit & Activity Log ({auditLog.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {auditLog.slice(0, 50).map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-4 px-5 py-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {a.action}{' '}
                    <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {a.module}
                    </span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{a.details}</div>
                </div>
                <div className="shrink-0 text-right text-[10px] text-slate-400">
                  <div>{a.actor}</div>
                  <div>{formatDateTime(a.timestamp)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetDemoData}
        title="Reset all demo data?"
        description="This clears all local edits and restores the default LEO AdSpace Tamil Nadu demo records."
        confirmLabel="Yes, Reset Data"
        danger
      />
    </div>
  );
};

import { create } from 'zustand';
import type {
  AdSpaceDatabase,
  AppNotification,
  AppSettings,
  ArtworkApprovalStatus,
  ArtworkRecord,
  AuditEntry,
  Booking,
  BookingStatus,
  ClientRecord,
  DemoRole,
  FieldRecord,
  FieldTaskStatus,
  Invoice,
  InvoiceExtraItem,
  MediaSite,
  PaymentEntry,
  PaymentMethod,
  Proposal,
  ProposalStatus,
} from '../types/domain';
import { createSeedDatabase, SCHEMA_VERSION } from '../data/seedData';
import {
  calculateInvoiceTotals,
  calculateProposalQuote,
  checkDimensionsMatch,
  deriveInvoicePaidAndDue,
  findBookingConflicts,
  validateDatabaseIntegrity,
} from '../lib/domainRules';
import { calcInclusiveDays, nextRefCode, roundCurrency, uid } from '../lib/format';
import { getRoleDefinition } from '../lib/permissions';
import { generateCreativePreview, generateSiteIllustration } from '../lib/siteArtwork';
import { addDays, format as formatDateFns, parseISO } from 'date-fns';

export const STORAGE_KEY = 'leo-adspace-db-v1';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

function loadDatabase(): AdSpaceDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as AdSpaceDatabase;
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray(parsed.sites) &&
      Array.isArray(parsed.bookings) &&
      parsed.settings
    ) {
      return parsed;
    }
  } catch {
    // Fallback to seed only when storage is unreadable
  }
  const seed = createSeedDatabase();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // ignore quota issues
  }
  return seed;
}

function saveDatabase(db: AdSpaceDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors gracefully
  }
}

function makeAudit(
  db: AdSpaceDatabase,
  module: AuditEntry['module'],
  action: string,
  details: string,
  entityId?: string,
  entityRef?: string,
): AuditEntry {
  const roleDef = getRoleDefinition(db.activeRole);
  return {
    id: uid('aud'),
    timestamp: new Date().toISOString(),
    actor: roleDef.label,
    role: db.activeRole,
    module,
    action,
    entityId,
    entityRef,
    details,
  };
}

function makeNotif(
  title: string,
  message: string,
  severity: AppNotification['severity'],
  linkTo: string,
): AppNotification {
  return {
    id: uid('not'),
    title,
    message,
    severity,
    linkTo,
    createdAt: new Date().toISOString(),
    read: false,
  };
}

function syncSiteAvailability(sites: MediaSite[], bookings: Booking[]): MediaSite[] {
  return sites.map((site) => {
    if (site.archived || site.status === 'Archived') {
      return { ...site, availability: 'Archived' as const };
    }
    if (site.status === 'Maintenance') {
      return { ...site, availability: 'Maintenance' as const };
    }
    const activeForSite = bookings.filter(
      (b) =>
        !b.archived &&
        b.siteId === site.id &&
        (b.bookingStatus === 'Active' || b.bookingStatus === 'Confirmed'),
    );
    const holdForSite = bookings.filter(
      (b) => !b.archived && b.siteId === site.id && b.bookingStatus === 'Hold',
    );
    if (activeForSite.length > 0) {
      return { ...site, availability: 'Booked' as const };
    }
    if (holdForSite.length > 0) {
      return { ...site, availability: 'On Hold' as const };
    }
    return { ...site, availability: 'Available' as const };
  });
}

interface AdSpaceStore extends AdSpaceDatabase {
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  setRole: (role: DemoRole) => void;
  toggleTheme: () => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;

  // Sites
  createSite: (input: {
    refCode?: string;
    title: string;
    format: string;
    locationLabel: string;
    branch: string;
    widthFt: number;
    heightFt: number;
    illumination: MediaSite['illumination'];
    visibilityNotes: string;
    imageRef?: string;
    imageLabel?: string;
    ownershipLabel: string;
    ratePerDay: number;
    productionChargeDefault: number;
    status: MediaSite['status'];
  }) => ActionResult<MediaSite>;
  updateSite: (id: string, patch: Partial<MediaSite>, revisionNote?: string) => ActionResult;
  archiveSite: (id: string, archive: boolean) => ActionResult;
  duplicateSite: (id: string) => ActionResult<MediaSite>;

  // Clients
  createClient: (input: Omit<ClientRecord, 'id' | 'refCode' | 'archived' | 'createdAt' | 'updatedAt'> & { refCode?: string }) => ActionResult<ClientRecord>;
  updateClient: (id: string, patch: Partial<ClientRecord>) => ActionResult;
  archiveClient: (id: string, archive: boolean) => ActionResult;

  // Proposals
  createProposal: (input: {
    refCode?: string;
    clientId: string;
    siteId: string;
    campaignObjective: string;
    startDate: string;
    endDate: string;
    ratePerDay: number;
    productionCharge: number;
    discount: number;
    status?: ProposalStatus;
    reviewNotes?: string;
    altSiteIds?: string[];
  }) => ActionResult<Proposal>;
  updateProposal: (id: string, patch: Partial<Proposal>, revisionNote?: string) => ActionResult;
  setProposalStatus: (id: string, status: ProposalStatus, reviewNotes?: string) => ActionResult;
  convertProposalToBooking: (proposalId: string, createAsHold?: boolean) => ActionResult<Booking>;
  archiveProposal: (id: string, archive: boolean) => ActionResult;
  duplicateProposal: (id: string) => ActionResult<Proposal>;

  // Bookings
  createBooking: (input: {
    refCode?: string;
    siteId: string;
    clientId: string;
    proposalId?: string;
    campaignName: string;
    startDate: string;
    endDate: string;
    installationDate: string;
    removalDate: string;
    bookingStatus: BookingStatus;
    ratePerDaySnapshot: number;
    productionChargeSnapshot: number;
    discountSnapshot: number;
    notes?: string;
  }) => ActionResult<Booking>;
  updateBookingStatus: (id: string, status: BookingStatus, reason: string) => ActionResult;
  rebookBooking: (id: string, startDate: string, endDate: string, reason: string) => ActionResult;
  archiveBooking: (id: string, archive: boolean) => ActionResult;

  // Artwork
  createArtwork: (input: {
    bookingId: string;
    artworkVersion: string;
    fileName: string;
    fileFormat: string;
    dimensions: string;
    localPreviewRef?: string;
    reviewNotes?: string;
  }) => ActionResult<ArtworkRecord>;
  reviseArtwork: (id: string, input: {
    artworkVersion: string;
    fileName: string;
    fileFormat: string;
    dimensions: string;
    localPreviewRef?: string;
    reviewNotes: string;
  }) => ActionResult;
  reviewArtwork: (id: string, status: ArtworkApprovalStatus, reviewNotes: string) => ActionResult;
  archiveArtwork: (id: string, archive: boolean) => ActionResult;

  // Field Records
  createFieldRecord: (input: {
    siteId: string;
    bookingId: string;
    campaignName: string;
    taskType: FieldRecord['taskType'];
    assignedWorker: string;
    visitDate: string;
    status: FieldTaskStatus;
    proofFileRef?: string;
    proofFileLabel?: string;
    issueNote?: string;
    notes?: string;
    linkedInstallationId?: string;
  }) => ActionResult<FieldRecord>;
  updateFieldRecord: (id: string, patch: Partial<FieldRecord>) => ActionResult;
  createRemovalFromInstallation: (installationId: string, visitDate: string) => ActionResult<FieldRecord>;
  archiveFieldRecord: (id: string, archive: boolean) => ActionResult;

  // Billing & Payments
  createInvoiceFromBooking: (bookingId: string, extras?: InvoiceExtraItem[], notes?: string) => ActionResult<Invoice>;
  updateInvoiceExtras: (id: string, extras: InvoiceExtraItem[], notes?: string) => ActionResult;
  postInvoice: (id: string) => ActionResult;
  reverseOrVoidInvoice: (id: string, mode: 'Voided' | 'Reversed', reason: string) => ActionResult;
  updateInvoiceRenewalDate: (id: string, date: string) => ActionResult;
  recordPayment: (input: {
    invoiceId: string;
    date: string;
    amount: number;
    method: PaymentMethod;
    referenceNote: string;
  }) => ActionResult<PaymentEntry>;
  archiveInvoice: (id: string, archive: boolean) => ActionResult;

  // Backup / Reset
  restoreDatabase: (candidate: unknown) => ActionResult;
  resetDemoData: () => void;
}

const initialDb = loadDatabase();

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}

applyThemeClass(initialDb.settings.theme);

export const useAdSpaceStore = create<AdSpaceStore>((set, get) => {
  const commit = (updater: (db: AdSpaceDatabase) => AdSpaceDatabase) => {
    const state = get();
    const currentDb: AdSpaceDatabase = {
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
    const next = updater(currentDb);
    next.lastUpdatedAt = new Date().toISOString();
    saveDatabase(next);
    set(next);
  };

  return {
    ...initialDb,
    toasts: [],

    pushToast: (toast) => {
      const id = uid('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    setRole: (role) => {
      commit((db) => ({
        ...db,
        activeRole: role,
        auditLog: [
          makeAudit(
            { ...db, activeRole: role },
            'system',
            'Switched demo role',
            `Active simulated session changed to ${getRoleDefinition(role).label}.`,
          ),
          ...db.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({
        type: 'info',
        title: `Role: ${getRoleDefinition(role).shortLabel}`,
        message: 'Simulated frontend permissions updated.',
      });
    },

    toggleTheme: () => {
      const nextTheme = get().settings.theme === 'dark' ? 'light' : 'dark';
      applyThemeClass(nextTheme);
      commit((db) => ({
        ...db,
        settings: { ...db.settings, theme: nextTheme },
      }));
    },

    updateSettings: (partial) => {
      if (partial.theme) applyThemeClass(partial.theme);
      commit((db) => ({
        ...db,
        settings: { ...db.settings, ...partial },
        auditLog: [
          makeAudit(db, 'settings', 'Updated settings', 'Saved workspace configuration locally.'),
          ...db.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: 'Settings saved', message: 'Persisted to local browser storage.' });
    },

    markAllNotificationsRead: () => {
      commit((db) => ({
        ...db,
        notifications: db.notifications.map((n) => ({ ...n, read: true })),
      }));
    },

    markNotificationRead: (id) => {
      commit((db) => ({
        ...db,
        notifications: db.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },

    createSite: (input) => {
      const db = get();
      if (!input.title.trim()) return { ok: false, error: 'Site title is required.' };
      if (input.ratePerDay < 0) return { ok: false, error: 'Rate per day cannot be negative.' };
      if (input.widthFt <= 0 || input.heightFt <= 0) {
        return { ok: false, error: 'Dimensions (width and height) must be positive numbers.' };
      }
      const refCode =
        input.refCode?.trim() ||
        nextRefCode(db.settings.numbering.sitePrefix, db.sites.map((s) => s.refCode));
      if (db.sites.some((s) => s.refCode.toLowerCase() === refCode.toLowerCase())) {
        return { ok: false, error: `Site reference code "${refCode}" already exists.` };
      }
      const dimensions = `${input.widthFt} ft × ${input.heightFt} ft`;
      const now = new Date().toISOString();
      const site: MediaSite = {
        id: uid('site'),
        refCode,
        title: input.title.trim(),
        format: input.format,
        locationLabel: input.locationLabel,
        branch: input.branch,
        dimensions,
        widthFt: input.widthFt,
        heightFt: input.heightFt,
        illumination: input.illumination,
        visibilityNotes: input.visibilityNotes.trim(),
        imageRef:
          input.imageRef ||
          generateSiteIllustration(input.format, input.title, input.locationLabel, dimensions),
        imageLabel: input.imageLabel || `${refCode}-mockup.svg`,
        ownershipLabel: input.ownershipLabel,
        ratePerDay: roundCurrency(input.ratePerDay),
        productionChargeDefault: roundCurrency(Math.max(0, input.productionChargeDefault || 0)),
        availability: input.status === 'Maintenance' ? 'Maintenance' : 'Available',
        status: input.status,
        archived: false,
        revisions: [
          {
            id: uid('rev'),
            version: 'v1.0',
            timestamp: now,
            actor: getRoleDefinition(db.activeRole).label,
            role: db.activeRole,
            summary: `Created site ${refCode} (${dimensions}) at ₹${input.ratePerDay}/day.`,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        sites: [site, ...cur.sites],
        auditLog: [
          makeAudit(cur, 'sites', `Registered site ${refCode}`, `${site.title} (${dimensions}) added.`, site.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Site ${refCode} added`, message: site.title });
      return { ok: true, data: site };
    },

    updateSite: (id, patch, revisionNote) => {
      const db = get();
      const existing = db.sites.find((s) => s.id === id);
      if (!existing) return { ok: false, error: 'Site not found.' };
      if (patch.ratePerDay !== undefined && patch.ratePerDay < 0) {
        return { ok: false, error: 'Rate cannot be negative.' };
      }
      const widthFt = patch.widthFt ?? existing.widthFt;
      const heightFt = patch.heightFt ?? existing.heightFt;
      const dimensions = `${widthFt} ft × ${heightFt} ft`;
      const now = new Date().toISOString();
      const nextVersion = `v${existing.revisions.length + 1}.0`;
      commit((cur) => {
        const updatedSites = cur.sites.map((s) =>
          s.id === id
            ? {
                ...s,
                ...patch,
                widthFt,
                heightFt,
                dimensions,
                revisions: [
                  {
                    id: uid('rev'),
                    version: nextVersion,
                    timestamp: now,
                    actor: getRoleDefinition(cur.activeRole).label,
                    role: cur.activeRole,
                    summary: revisionNote || `Updated site specification/rate (${dimensions}).`,
                  },
                  ...s.revisions,
                ],
                updatedAt: now,
              }
            : s,
        );
        return {
          ...cur,
          sites: syncSiteAvailability(updatedSites, cur.bookings),
          auditLog: [
            makeAudit(cur, 'sites', `Updated site ${existing.refCode}`, revisionNote || 'Edited site metadata.', id, existing.refCode),
            ...cur.auditLog,
          ].slice(0, 200),
        };
      });
      get().pushToast({ type: 'success', title: `Updated ${existing.refCode}` });
      return { ok: true };
    },

    archiveSite: (id, archive) => {
      const existing = get().sites.find((s) => s.id === id);
      if (!existing) return { ok: false, error: 'Site not found.' };
      commit((cur) => {
        const updated = cur.sites.map((s) =>
          s.id === id
            ? {
                ...s,
                archived: archive,
                status: archive ? ('Archived' as const) : ('Active' as const),
                updatedAt: new Date().toISOString(),
              }
            : s,
        );
        return {
          ...cur,
          sites: syncSiteAvailability(updated, cur.bookings),
          auditLog: [
            makeAudit(cur, 'sites', `${archive ? 'Archived' : 'Restored'} site ${existing.refCode}`, existing.title, id, existing.refCode),
            ...cur.auditLog,
          ].slice(0, 200),
        };
      });
      get().pushToast({ type: 'info', title: `${existing.refCode} ${archive ? 'archived' : 'restored'}` });
      return { ok: true };
    },

    duplicateSite: (id) => {
      const src = get().sites.find((s) => s.id === id);
      if (!src) return { ok: false, error: 'Site not found.' };
      return get().createSite({
        title: `${src.title} (Copy)`,
        format: src.format,
        locationLabel: src.locationLabel,
        branch: src.branch,
        widthFt: src.widthFt,
        heightFt: src.heightFt,
        illumination: src.illumination,
        visibilityNotes: src.visibilityNotes,
        ownershipLabel: src.ownershipLabel,
        ratePerDay: src.ratePerDay,
        productionChargeDefault: src.productionChargeDefault,
        status: 'Under Review',
      });
    },

    createClient: (input) => {
      const db = get();
      if (!input.alias.trim()) return { ok: false, error: 'Client alias is required.' };
      const refCode =
        input.refCode?.trim() ||
        nextRefCode(db.settings.numbering.clientPrefix, db.clients.map((c) => c.refCode));
      if (db.clients.some((c) => c.refCode.toLowerCase() === refCode.toLowerCase())) {
        return { ok: false, error: `Client code "${refCode}" already exists.` };
      }
      const now = new Date().toISOString();
      const client: ClientRecord = {
        ...input,
        id: uid('cl'),
        refCode,
        alias: input.alias.trim(),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        clients: [client, ...cur.clients],
        auditLog: [
          makeAudit(cur, 'clients', `Added client ${refCode}`, client.alias, client.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Client ${refCode} added`, message: client.alias });
      return { ok: true, data: client };
    },

    updateClient: (id, patch) => {
      const existing = get().clients.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Client not found.' };
      commit((cur) => ({
        ...cur,
        clients: cur.clients.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c,
        ),
        auditLog: [
          makeAudit(cur, 'clients', `Updated client ${existing.refCode}`, existing.alias, id, existing.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Client ${existing.refCode} updated` });
      return { ok: true };
    },

    archiveClient: (id, archive) => {
      const existing = get().clients.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Client not found.' };
      commit((cur) => ({
        ...cur,
        clients: cur.clients.map((c) =>
          c.id === id ? { ...c, archived: archive, updatedAt: new Date().toISOString() } : c,
        ),
      }));
      get().pushToast({ type: 'info', title: `${existing.refCode} ${archive ? 'archived' : 'restored'}` });
      return { ok: true };
    },

    createProposal: (input) => {
      const db = get();
      if (!input.clientId || !input.siteId) {
        return { ok: false, error: 'Select both client and media site.' };
      }
      if (!input.campaignObjective.trim()) {
        return { ok: false, error: 'Campaign objective is required.' };
      }
      const calc = calculateProposalQuote(
        input.startDate,
        input.endDate,
        input.ratePerDay,
        input.productionCharge,
        input.discount,
      );
      if (calc.bookedDays <= 0) {
        return { ok: false, error: 'End date must be on or after start date.' };
      }
      const refCode =
        input.refCode?.trim() ||
        nextRefCode(db.settings.numbering.proposalPrefix, db.proposals.map((p) => p.refCode));
      if (db.proposals.some((p) => p.refCode.toLowerCase() === refCode.toLowerCase())) {
        return { ok: false, error: `Proposal code "${refCode}" already exists.` };
      }
      const comparisonItems = [
        {
          id: uid('pli'),
          siteId: input.siteId,
          startDate: input.startDate,
          endDate: input.endDate,
          bookedDays: calc.bookedDays,
          ratePerDay: roundCurrency(input.ratePerDay),
          productionCharge: calc.productionCharge,
          discount: calc.discount,
          lineTotal: calc.totalAmount,
        },
        ...(input.altSiteIds ?? []).map((altId) => {
          const altSite = db.sites.find((s) => s.id === altId);
          const altCalc = calculateProposalQuote(
            input.startDate,
            input.endDate,
            altSite?.ratePerDay ?? 0,
            altSite?.productionChargeDefault ?? 0,
            0,
          );
          return {
            id: uid('pli'),
            siteId: altId,
            startDate: input.startDate,
            endDate: input.endDate,
            bookedDays: altCalc.bookedDays,
            ratePerDay: altSite?.ratePerDay ?? 0,
            productionCharge: altCalc.productionCharge,
            discount: 0,
            lineTotal: altCalc.totalAmount,
          };
        }),
      ];
      const now = new Date().toISOString();
      const proposal: Proposal = {
        id: uid('prp'),
        refCode,
        clientId: input.clientId,
        siteId: input.siteId,
        campaignObjective: input.campaignObjective.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        bookedDays: calc.bookedDays,
        ratePerDay: roundCurrency(input.ratePerDay),
        productionCharge: calc.productionCharge,
        discount: calc.discount,
        totalAmount: calc.totalAmount,
        comparisonItems,
        status: input.status ?? 'Draft',
        reviewNotes: input.reviewNotes?.trim() || '',
        ownerName: getRoleDefinition(db.activeRole).label,
        revisions: [
          {
            id: uid('rev'),
            version: 'v1.0',
            timestamp: now,
            actor: getRoleDefinition(db.activeRole).label,
            role: db.activeRole,
            summary: `Created quote for ${calc.bookedDays} days (₹${calc.totalAmount.toLocaleString('en-IN')}).`,
          },
        ],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        proposals: [proposal, ...cur.proposals],
        auditLog: [
          makeAudit(cur, 'proposals', `Created proposal ${refCode}`, proposal.campaignObjective, proposal.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Proposal ${refCode} created` });
      return { ok: true, data: proposal };
    },

    updateProposal: (id, patch, revisionNote) => {
      const db = get();
      const existing = db.proposals.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Proposal not found.' };
      if (existing.status === 'Accepted' && existing.acceptedSnapshot) {
        return { ok: false, error: 'Accepted proposals have locked price snapshots. Duplicate to revise.' };
      }
      const startDate = patch.startDate ?? existing.startDate;
      const endDate = patch.endDate ?? existing.endDate;
      const ratePerDay = patch.ratePerDay ?? existing.ratePerDay;
      const productionCharge = patch.productionCharge ?? existing.productionCharge;
      const discount = patch.discount ?? existing.discount;
      const calc = calculateProposalQuote(startDate, endDate, ratePerDay, productionCharge, discount);
      if (calc.bookedDays <= 0) return { ok: false, error: 'Invalid date range.' };
      const now = new Date().toISOString();
      commit((cur) => ({
        ...cur,
        proposals: cur.proposals.map((p) =>
          p.id === id
            ? {
                ...p,
                ...patch,
                startDate,
                endDate,
                bookedDays: calc.bookedDays,
                ratePerDay,
                productionCharge: calc.productionCharge,
                discount: calc.discount,
                totalAmount: calc.totalAmount,
                revisions: [
                  {
                    id: uid('rev'),
                    version: `v${p.revisions.length + 1}.0`,
                    timestamp: now,
                    actor: getRoleDefinition(cur.activeRole).label,
                    role: cur.activeRole,
                    summary: revisionNote || `Revised quote total to ₹${calc.totalAmount.toLocaleString('en-IN')}.`,
                  },
                  ...p.revisions,
                ],
                updatedAt: now,
              }
            : p,
        ),
        auditLog: [
          makeAudit(cur, 'proposals', `Updated ${existing.refCode}`, revisionNote || 'Edited proposal.', id, existing.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Proposal ${existing.refCode} updated` });
      return { ok: true };
    },

    setProposalStatus: (id, status, reviewNotes) => {
      const db = get();
      const prop = db.proposals.find((p) => p.id === id);
      if (!prop) return { ok: false, error: 'Proposal not found.' };
      const site = db.sites.find((s) => s.id === prop.siteId);
      const now = new Date().toISOString();
      const calc = calculateProposalQuote(
        prop.startDate,
        prop.endDate,
        prop.ratePerDay,
        prop.productionCharge,
        prop.discount,
      );
      const acceptedSnapshot =
        status === 'Accepted' && site
          ? {
              acceptedAt: now,
              acceptedBy: getRoleDefinition(db.activeRole).label,
              siteId: site.id,
              siteRefCode: site.refCode,
              siteTitle: site.title,
              dimensions: site.dimensions,
              startDate: prop.startDate,
              endDate: prop.endDate,
              bookedDays: calc.bookedDays,
              ratePerDay: prop.ratePerDay,
              productionCharge: prop.productionCharge,
              discount: prop.discount,
              baseAmount: calc.baseAmount,
              totalAmount: calc.totalAmount,
            }
          : prop.acceptedSnapshot;

      commit((cur) => ({
        ...cur,
        proposals: cur.proposals.map((p) =>
          p.id === id
            ? {
                ...p,
                status,
                acceptedSnapshot,
                reviewNotes: reviewNotes ?? p.reviewNotes,
                revisions: [
                  {
                    id: uid('rev'),
                    version: `v${p.revisions.length + 1}.0`,
                    timestamp: now,
                    actor: getRoleDefinition(cur.activeRole).label,
                    role: cur.activeRole,
                    summary:
                      status === 'Accepted'
                        ? `Accepted proposal & locked price snapshot (₹${calc.totalAmount.toLocaleString('en-IN')}).`
                        : `Status changed to ${status}.`,
                  },
                  ...p.revisions,
                ],
                updatedAt: now,
              }
            : p,
        ),
        auditLog: [
          makeAudit(cur, 'proposals', `${prop.refCode} → ${status}`, reviewNotes || `Proposal moved to ${status}.`, id, prop.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({
        type: status === 'Accepted' ? 'success' : status === 'Rejected' ? 'warning' : 'info',
        title: `${prop.refCode} marked ${status}`,
        message: status === 'Accepted' ? 'Price snapshot locked for booking.' : undefined,
      });
      return { ok: true };
    },

    convertProposalToBooking: (proposalId, createAsHold = false) => {
      const db = get();
      const prop = db.proposals.find((p) => p.id === proposalId);
      if (!prop) return { ok: false, error: 'Proposal not found.' };
      const existingBkg = db.bookings.find((b) => b.proposalId === proposalId && b.bookingStatus !== 'Cancelled');
      if (existingBkg) {
        return { ok: false, error: `Already linked to active booking ${existingBkg.refCode}.` };
      }
      const installDate = formatDateFns(addDays(parseISO(prop.startDate), -1), 'yyyy-MM-dd');
      const removalDate = formatDateFns(addDays(parseISO(prop.endDate), 1), 'yyyy-MM-dd');
      const res = get().createBooking({
        siteId: prop.siteId,
        clientId: prop.clientId,
        proposalId: prop.id,
        campaignName: prop.campaignObjective,
        startDate: prop.startDate,
        endDate: prop.endDate,
        installationDate: installDate,
        removalDate,
        bookingStatus: createAsHold ? 'Hold' : 'Confirmed',
        ratePerDaySnapshot: prop.acceptedSnapshot?.ratePerDay ?? prop.ratePerDay,
        productionChargeSnapshot: prop.acceptedSnapshot?.productionCharge ?? prop.productionCharge,
        discountSnapshot: prop.acceptedSnapshot?.discount ?? prop.discount,
        notes: `Converted from Proposal ${prop.refCode}.`,
      });
      return res;
    },

    archiveProposal: (id, archive) => {
      const prop = get().proposals.find((p) => p.id === id);
      if (!prop) return { ok: false, error: 'Proposal not found.' };
      commit((cur) => ({
        ...cur,
        proposals: cur.proposals.map((p) =>
          p.id === id ? { ...p, archived: archive, updatedAt: new Date().toISOString() } : p,
        ),
      }));
      get().pushToast({ type: 'info', title: `${prop.refCode} ${archive ? 'archived' : 'restored'}` });
      return { ok: true };
    },

    duplicateProposal: (id) => {
      const src = get().proposals.find((p) => p.id === id);
      if (!src) return { ok: false, error: 'Proposal not found.' };
      return get().createProposal({
        clientId: src.clientId,
        siteId: src.siteId,
        campaignObjective: `${src.campaignObjective} (Revision Copy)`,
        startDate: src.startDate,
        endDate: src.endDate,
        ratePerDay: src.ratePerDay,
        productionCharge: src.productionCharge,
        discount: src.discount,
        status: 'Draft',
        reviewNotes: `Duplicated from ${src.refCode}.`,
      });
    },

    createBooking: (input) => {
      const db = get();
      if (!input.siteId || !input.clientId || !input.campaignName.trim()) {
        return { ok: false, error: 'Site, client, and campaign name are required.' };
      }
      if (calcInclusiveDays(input.startDate, input.endDate) <= 0) {
        return { ok: false, error: 'End date must be on or after start date.' };
      }
      if (input.bookingStatus !== 'Cancelled') {
        const conflicts = findBookingConflicts(db.bookings, input.siteId, input.startDate, input.endDate);
        if (conflicts.length > 0) {
          const list = conflicts.map((c) => `${c.refCode} (${c.startDate} to ${c.endDate}, ${c.bookingStatus})`).join('; ');
          return {
            ok: false,
            error: `Date conflict detected on this site with: ${list}. Choose another period or cancel the conflicting hold.`,
          };
        }
      }
      const refCode =
        input.refCode?.trim() ||
        nextRefCode(db.settings.numbering.bookingPrefix, db.bookings.map((b) => b.refCode));
      const now = new Date().toISOString();
      const holdExpiresAt =
        input.bookingStatus === 'Hold'
          ? formatDateFns(addDays(new Date(), db.settings.rules.holdDurationDays), 'yyyy-MM-dd')
          : undefined;
      const booking: Booking = {
        id: uid('bkg'),
        refCode,
        siteId: input.siteId,
        proposalId: input.proposalId,
        clientId: input.clientId,
        campaignName: input.campaignName.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        installationDate: input.installationDate || input.startDate,
        removalDate: input.removalDate || input.endDate,
        bookingStatus: input.bookingStatus,
        ownerName: getRoleDefinition(db.activeRole).label,
        holdExpiresAt,
        ratePerDaySnapshot: roundCurrency(input.ratePerDaySnapshot),
        productionChargeSnapshot: roundCurrency(input.productionChargeSnapshot),
        discountSnapshot: roundCurrency(input.discountSnapshot),
        notes: input.notes?.trim() || '',
        history: [
          {
            id: uid('bh'),
            timestamp: now,
            actor: getRoleDefinition(db.activeRole).label,
            action: `Created booking (${input.bookingStatus})`,
            toStatus: input.bookingStatus,
            detail: input.proposalId
              ? `Linked to proposal and locked snapshot ₹${input.ratePerDaySnapshot}/day.`
              : `Direct reservation for ${input.startDate} to ${input.endDate}.`,
          },
        ],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => {
        const nextBookings = [booking, ...cur.bookings];
        return {
          ...cur,
          bookings: nextBookings,
          sites: syncSiteAvailability(cur.sites, nextBookings),
          auditLog: [
            makeAudit(cur, 'bookings', `Reserved ${refCode}`, `${booking.campaignName} (${booking.startDate} to ${booking.endDate}).`, booking.id, refCode),
            ...cur.auditLog,
          ].slice(0, 200),
          notifications: [
            makeNotif(
              `Booking ${refCode} ${booking.bookingStatus}`,
              `${booking.campaignName} scheduled ${booking.startDate} to ${booking.endDate}.`,
              'success',
              `/bookings/${booking.id}`,
            ),
            ...cur.notifications,
          ].slice(0, 40),
        };
      });
      get().pushToast({ type: 'success', title: `Booking ${refCode} created`, message: booking.campaignName });
      return { ok: true, data: booking };
    },

    updateBookingStatus: (id, status, reason) => {
      const db = get();
      const bkg = db.bookings.find((b) => b.id === id);
      if (!bkg) return { ok: false, error: 'Booking not found.' };
      if (
        status === 'Active' &&
        db.settings.rules.requireApprovedArtworkBeforeActive
      ) {
        const approvedArt = db.artworks.find(
          (a) => a.bookingId === id && a.clientApproval === 'Approved' && a.locked,
        );
        if (!approvedArt) {
          return {
            ok: false,
            error: 'Rule enforced: An approved & locked artwork revision is required before setting a booking Active.',
          };
        }
      }
      const now = new Date().toISOString();
      commit((cur) => {
        const nextBookings = cur.bookings.map((b) =>
          b.id === id
            ? {
                ...b,
                bookingStatus: status,
                history: [
                  {
                    id: uid('bh'),
                    timestamp: now,
                    actor: getRoleDefinition(cur.activeRole).label,
                    action: `Changed status to ${status}`,
                    fromStatus: b.bookingStatus,
                    toStatus: status,
                    detail: reason || `Status updated from ${b.bookingStatus} to ${status}.`,
                  },
                  ...b.history,
                ],
                updatedAt: now,
              }
            : b,
        );
        return {
          ...cur,
          bookings: nextBookings,
          sites: syncSiteAvailability(cur.sites, nextBookings),
          auditLog: [
            makeAudit(cur, 'bookings', `${bkg.refCode} → ${status}`, reason || 'Booking status transition.', id, bkg.refCode),
            ...cur.auditLog,
          ].slice(0, 200),
        };
      });
      get().pushToast({
        type: status === 'Cancelled' ? 'warning' : 'success',
        title: `${bkg.refCode} marked ${status}`,
      });
      return { ok: true };
    },

    rebookBooking: (id, startDate, endDate, reason) => {
      const db = get();
      const bkg = db.bookings.find((b) => b.id === id);
      if (!bkg) return { ok: false, error: 'Booking not found.' };
      if (calcInclusiveDays(startDate, endDate) <= 0) {
        return { ok: false, error: 'End date must be on or after start date.' };
      }
      const conflicts = findBookingConflicts(db.bookings, bkg.siteId, startDate, endDate, id);
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: `Overlap conflict with ${conflicts.map((c) => c.refCode).join(', ')}.`,
        };
      }
      const now = new Date().toISOString();
      const installDate = formatDateFns(addDays(parseISO(startDate), -1), 'yyyy-MM-dd');
      const removalDate = formatDateFns(addDays(parseISO(endDate), 1), 'yyyy-MM-dd');
      commit((cur) => {
        const nextBookings = cur.bookings.map((b) =>
          b.id === id
            ? {
                ...b,
                startDate,
                endDate,
                installationDate: installDate,
                removalDate,
                bookingStatus: 'Rebooked' as const,
                history: [
                  {
                    id: uid('bh'),
                    timestamp: now,
                    actor: getRoleDefinition(cur.activeRole).label,
                    action: 'Rebooked interval',
                    fromStatus: b.bookingStatus,
                    toStatus: 'Rebooked' as const,
                    detail: `Shifted from ${b.startDate}–${b.endDate} to ${startDate}–${endDate}. Reason: ${reason}`,
                  },
                  ...b.history,
                ],
                updatedAt: now,
              }
            : b,
        );
        return {
          ...cur,
          bookings: nextBookings,
          sites: syncSiteAvailability(cur.sites, nextBookings),
          auditLog: [
            makeAudit(cur, 'bookings', `Rebooked ${bkg.refCode}`, `${startDate} to ${endDate}. ${reason}`, id, bkg.refCode),
            ...cur.auditLog,
          ].slice(0, 200),
        };
      });
      get().pushToast({ type: 'success', title: `${bkg.refCode} rebooked`, message: `${startDate} → ${endDate}` });
      return { ok: true };
    },

    archiveBooking: (id, archive) => {
      const bkg = get().bookings.find((b) => b.id === id);
      if (!bkg) return { ok: false, error: 'Booking not found.' };
      commit((cur) => {
        const nextBookings = cur.bookings.map((b) =>
          b.id === id ? { ...b, archived: archive, updatedAt: new Date().toISOString() } : b,
        );
        return {
          ...cur,
          bookings: nextBookings,
          sites: syncSiteAvailability(cur.sites, nextBookings),
        };
      });
      get().pushToast({ type: 'info', title: `${bkg.refCode} ${archive ? 'archived' : 'restored'}` });
      return { ok: true };
    },

    createArtwork: (input) => {
      const db = get();
      const booking = db.bookings.find((b) => b.id === input.bookingId);
      if (!booking) return { ok: false, error: 'Select a valid campaign booking.' };
      const site = db.sites.find((s) => s.id === booking.siteId);
      const refCode = nextRefCode(db.settings.numbering.artworkPrefix, db.artworks.map((a) => a.refCode));
      const now = new Date().toISOString();
      const artwork: ArtworkRecord = {
        id: uid('art'),
        refCode,
        bookingId: booking.id,
        siteId: booking.siteId,
        campaignName: booking.campaignName,
        artworkVersion: input.artworkVersion.trim() || 'v1.0',
        fileName: input.fileName.trim() || `${refCode.toLowerCase()}.pdf`,
        fileFormat: input.fileFormat || 'PDF Print Ready',
        localPreviewRef:
          input.localPreviewRef ||
          generateCreativePreview(booking.campaignName, input.artworkVersion || 'v1.0', input.dimensions),
        dimensions: input.dimensions.trim(),
        expectedDimensions: site?.dimensions ?? input.dimensions.trim(),
        reviewNotes: input.reviewNotes?.trim() || '',
        clientApproval: 'Pending',
        locked: false,
        versionHistory: [],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        artworks: [artwork, ...cur.artworks],
        auditLog: [
          makeAudit(cur, 'artwork', `Uploaded artwork ${refCode}`, `${artwork.fileName} (${artwork.artworkVersion})`, artwork.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Artwork ${refCode} logged`, message: artwork.fileName });
      return { ok: true, data: artwork };
    },

    reviseArtwork: (id, input) => {
      const db = get();
      const existing = db.artworks.find((a) => a.id === id);
      if (!existing) return { ok: false, error: 'Artwork record not found.' };
      if (existing.locked) {
        return { ok: false, error: 'Approved artwork metadata is locked. Create a new artwork record to supersede it.' };
      }
      const now = new Date().toISOString();
      commit((cur) => ({
        ...cur,
        artworks: cur.artworks.map((a) =>
          a.id === id
            ? {
                ...a,
                versionHistory: [
                  {
                    id: uid('av'),
                    version: a.artworkVersion,
                    fileName: a.fileName,
                    dimensions: a.dimensions,
                    fileFormat: a.fileFormat,
                    reviewNotes: a.reviewNotes,
                    status: a.clientApproval,
                    updatedAt: a.updatedAt,
                    updatedBy: getRoleDefinition(cur.activeRole).label,
                  },
                  ...a.versionHistory,
                ],
                artworkVersion: input.artworkVersion,
                fileName: input.fileName,
                fileFormat: input.fileFormat,
                dimensions: input.dimensions,
                localPreviewRef:
                  input.localPreviewRef ||
                  generateCreativePreview(a.campaignName, input.artworkVersion, input.dimensions),
                reviewNotes: input.reviewNotes,
                clientApproval: 'Pending' as const,
                updatedAt: now,
              }
            : a,
        ),
        auditLog: [
          makeAudit(cur, 'artwork', `Revised ${existing.refCode} to ${input.artworkVersion}`, input.reviewNotes, id, existing.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `${existing.refCode} updated to ${input.artworkVersion}` });
      return { ok: true };
    },

    reviewArtwork: (id, status, reviewNotes) => {
      const db = get();
      const art = db.artworks.find((a) => a.id === id);
      if (!art) return { ok: false, error: 'Artwork not found.' };
      if (art.locked) return { ok: false, error: 'Artwork metadata is already approved and locked.' };
      if (status === 'Approved' && !checkDimensionsMatch(art.dimensions, art.expectedDimensions)) {
        return {
          ok: false,
          error: `Dimension mismatch: artwork is "${art.dimensions}", site requires "${art.expectedDimensions}". Submit a revised version first.`,
        };
      }
      const now = new Date().toISOString();
      const approvedDate = status === 'Approved' ? now.slice(0, 10) : undefined;
      commit((cur) => ({
        ...cur,
        artworks: cur.artworks.map((a) =>
          a.id === id
            ? {
                ...a,
                clientApproval: status,
                reviewNotes,
                approvedDate: approvedDate ?? a.approvedDate,
                approvedBy: status === 'Approved' ? getRoleDefinition(cur.activeRole).label : a.approvedBy,
                locked: status === 'Approved',
                updatedAt: now,
              }
            : a,
        ),
        auditLog: [
          makeAudit(
            cur,
            'artwork',
            `${art.refCode} → ${status}${status === 'Approved' ? ' (Locked)' : ''}`,
            reviewNotes || 'Review recorded locally.',
            id,
            art.refCode,
          ),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({
        type: status === 'Approved' ? 'success' : status === 'Rejected' ? 'error' : 'warning',
        title: `${art.refCode} ${status}`,
        message: status === 'Approved' ? 'Accepted file metadata is now locked.' : undefined,
      });
      return { ok: true };
    },

    archiveArtwork: (id, archive) => {
      const art = get().artworks.find((a) => a.id === id);
      if (!art) return { ok: false, error: 'Artwork not found.' };
      commit((cur) => ({
        ...cur,
        artworks: cur.artworks.map((a) => (a.id === id ? { ...a, archived: archive } : a)),
      }));
      return { ok: true };
    },

    createFieldRecord: (input) => {
      const db = get();
      if (!input.siteId || !input.bookingId) {
        return { ok: false, error: 'Select both site and booking.' };
      }
      const refCode = nextRefCode(db.settings.numbering.fieldPrefix, db.fieldRecords.map((f) => f.refCode));
      const now = new Date().toISOString();
      const record: FieldRecord = {
        id: uid('fld'),
        refCode,
        siteId: input.siteId,
        bookingId: input.bookingId,
        campaignName: input.campaignName,
        taskType: input.taskType,
        assignedWorker: input.assignedWorker,
        visitDate: input.visitDate,
        status: input.status,
        proofFileRef: input.proofFileRef || '',
        proofFileLabel: input.proofFileLabel || '',
        issueNote: input.issueNote || '',
        linkedInstallationId: input.linkedInstallationId,
        notes: input.notes || '',
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        fieldRecords: [record, ...cur.fieldRecords],
        auditLog: [
          makeAudit(cur, 'installations', `Logged ${record.taskType} task ${refCode}`, `${record.campaignName} assigned to ${record.assignedWorker}.`, record.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Field task ${refCode} created` });
      return { ok: true, data: record };
    },

    updateFieldRecord: (id, patch) => {
      const existing = get().fieldRecords.find((f) => f.id === id);
      if (!existing) return { ok: false, error: 'Field record not found.' };
      const now = new Date().toISOString();
      commit((cur) => ({
        ...cur,
        fieldRecords: cur.fieldRecords.map((f) =>
          f.id === id ? { ...f, ...patch, updatedAt: now } : f,
        ),
        auditLog: [
          makeAudit(
            cur,
            'installations',
            `Updated ${existing.refCode}`,
            patch.status ? `Status → ${patch.status}. ${patch.issueNote ?? ''}` : 'Updated documentation.',
            id,
            existing.refCode,
          ),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `${existing.refCode} updated` });
      return { ok: true };
    },

    createRemovalFromInstallation: (installationId, visitDate) => {
      const db = get();
      const inst = db.fieldRecords.find((f) => f.id === installationId);
      if (!inst) return { ok: false, error: 'Installation record not found.' };
      if (inst.removalTaskId) {
        return { ok: false, error: 'A linked removal task already exists for this installation.' };
      }
      const res = get().createFieldRecord({
        siteId: inst.siteId,
        bookingId: inst.bookingId,
        campaignName: inst.campaignName,
        taskType: 'Removal',
        assignedWorker: inst.assignedWorker,
        visitDate,
        status: 'Scheduled',
        linkedInstallationId: inst.id,
        notes: `Removal task auto-linked from ${inst.refCode}.`,
      });
      if (res.ok && res.data) {
        const removalId = res.data.id;
        commit((cur) => ({
          ...cur,
          fieldRecords: cur.fieldRecords.map((f) =>
            f.id === installationId ? { ...f, removalTaskId: removalId } : f,
          ),
        }));
      }
      return res;
    },

    archiveFieldRecord: (id, archive) => {
      commit((cur) => ({
        ...cur,
        fieldRecords: cur.fieldRecords.map((f) => (f.id === id ? { ...f, archived: archive } : f)),
      }));
      return { ok: true };
    },

    createInvoiceFromBooking: (bookingId, extras = [], notes = '') => {
      const db = get();
      const bkg = db.bookings.find((b) => b.id === bookingId);
      if (!bkg) return { ok: false, error: 'Booking not found.' };
      const dup = db.invoices.find(
        (i) => i.bookingId === bookingId && i.status !== 'Voided' && i.status !== 'Reversed' && !i.archived,
      );
      if (dup) {
        return { ok: false, error: `Booking ${bkg.refCode} already has active invoice ${dup.refCode}.` };
      }
      const bookedDays = calcInclusiveDays(bkg.startDate, bkg.endDate);
      const taxPct = db.settings.rules.defaultTaxPercent;
      const calc = calculateInvoiceTotals(
        bookedDays,
        bkg.ratePerDaySnapshot,
        bkg.productionChargeSnapshot,
        bkg.discountSnapshot,
        extras,
        taxPct,
      );
      const refCode = nextRefCode(db.settings.numbering.invoicePrefix, db.invoices.map((i) => i.refCode));
      const issueDate = new Date().toISOString().slice(0, 10);
      const dueDate = formatDateFns(addDays(new Date(), db.settings.rules.defaultPaymentDueDays), 'yyyy-MM-dd');
      const now = new Date().toISOString();
      const invoice: Invoice = {
        id: uid('inv'),
        refCode,
        bookingId: bkg.id,
        proposalId: bkg.proposalId,
        clientId: bkg.clientId,
        siteId: bkg.siteId,
        campaignName: bkg.campaignName,
        bookedDays,
        ratePerDay: bkg.ratePerDaySnapshot,
        baseAmount: calc.baseAmount,
        productionCharge: bkg.productionChargeSnapshot,
        discount: bkg.discountSnapshot,
        extras,
        extrasTotal: calc.extrasTotal,
        subtotal: calc.subtotal,
        taxPercent: taxPct,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
        paidAmount: 0,
        dueAmount: calc.totalAmount,
        status: 'Draft',
        issueDate,
        dueDate,
        renewalProspectDate: formatDateFns(addDays(parseISO(bkg.endDate), -3), 'yyyy-MM-dd'),
        notes,
        revisions: [
          {
            id: uid('rev'),
            version: 'v1.0',
            timestamp: now,
            actor: getRoleDefinition(db.activeRole).label,
            role: db.activeRole,
            summary: `Generated from booking ${bkg.refCode} snapshot (₹${bkg.ratePerDaySnapshot}/day × ${bookedDays} days).`,
          },
        ],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((cur) => ({
        ...cur,
        invoices: [invoice, ...cur.invoices],
        auditLog: [
          makeAudit(cur, 'billing', `Generated invoice ${refCode}`, `Total ₹${invoice.totalAmount.toLocaleString('en-IN')} from ${bkg.refCode}.`, invoice.id, refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `Invoice ${refCode} drafted`, message: `Total ₹${invoice.totalAmount.toLocaleString('en-IN')}` });
      return { ok: true, data: invoice };
    },

    updateInvoiceExtras: (id, extras, notes) => {
      const db = get();
      const inv = db.invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status !== 'Draft') {
        return { ok: false, error: 'Only Draft invoices can be modified. Reverse posted invoices instead.' };
      }
      const calc = calculateInvoiceTotals(
        inv.bookedDays,
        inv.ratePerDay,
        inv.productionCharge,
        inv.discount,
        extras,
        inv.taxPercent,
      );
      commit((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) =>
          i.id === id
            ? {
                ...i,
                extras,
                extrasTotal: calc.extrasTotal,
                subtotal: calc.subtotal,
                taxAmount: calc.taxAmount,
                totalAmount: calc.totalAmount,
                dueAmount: calc.totalAmount,
                notes: notes ?? i.notes,
                updatedAt: new Date().toISOString(),
              }
            : i,
        ),
      }));
      get().pushToast({ type: 'success', title: `${inv.refCode} charges updated` });
      return { ok: true };
    },

    postInvoice: (id) => {
      const inv = get().invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status !== 'Draft') return { ok: false, error: 'Only Draft invoices can be posted.' };
      commit((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) =>
          i.id === id ? { ...i, status: 'Posted' as const, updatedAt: new Date().toISOString() } : i,
        ),
        auditLog: [
          makeAudit(cur, 'billing', `Posted invoice ${inv.refCode}`, `Posted ₹${inv.totalAmount.toLocaleString('en-IN')} locally.`, id, inv.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'success', title: `${inv.refCode} posted` });
      return { ok: true };
    },

    reverseOrVoidInvoice: (id, mode, reason) => {
      const inv = get().invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (!reason.trim()) return { ok: false, error: 'A reason is required for reversal or voiding.' };
      commit((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) =>
          i.id === id
            ? {
                ...i,
                status: mode,
                dueAmount: 0,
                reversalReason: reason.trim(),
                updatedAt: new Date().toISOString(),
              }
            : i,
        ),
        auditLog: [
          makeAudit(cur, 'billing', `${inv.refCode} → ${mode}`, reason.trim(), id, inv.refCode),
          ...cur.auditLog,
        ].slice(0, 200),
      }));
      get().pushToast({ type: 'warning', title: `${inv.refCode} ${mode}` });
      return { ok: true };
    },

    updateInvoiceRenewalDate: (id, date) => {
      commit((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) =>
          i.id === id ? { ...i, renewalProspectDate: date, updatedAt: new Date().toISOString() } : i,
        ),
      }));
      get().pushToast({ type: 'success', title: 'Renewal prospect date updated' });
      return { ok: true };
    },

    recordPayment: (input) => {
      const db = get();
      const inv = db.invoices.find((i) => i.id === input.invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided' || inv.status === 'Reversed' || inv.status === 'Draft') {
        return { ok: false, error: `Cannot record payment against a ${inv.status} invoice.` };
      }
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than zero.' };
      }
      if (input.amount > inv.dueAmount + 0.01) {
        return { ok: false, error: `Amount exceeds remaining due (₹${inv.dueAmount.toLocaleString('en-IN')}).` };
      }
      const refCode = nextRefCode(db.settings.numbering.paymentPrefix, db.payments.map((p) => p.refCode));
      const now = new Date().toISOString();
      const entry: PaymentEntry = {
        id: uid('pay'),
        refCode,
        invoiceId: inv.id,
        date: input.date,
        amount: roundCurrency(input.amount),
        method: input.method,
        referenceNote: input.referenceNote.trim() || `Demo entry ${refCode}`,
        recordedBy: getRoleDefinition(db.activeRole).label,
        createdAt: now,
      };
      commit((cur) => {
        const nextPayments = [entry, ...cur.payments];
        const { paidAmount, dueAmount } = deriveInvoicePaidAndDue(inv, nextPayments);
        const nextStatus = dueAmount <= 0 ? ('Paid' as const) : ('Partially Paid' as const);
        return {
          ...cur,
          payments: nextPayments,
          invoices: cur.invoices.map((i) =>
            i.id === inv.id
              ? { ...i, paidAmount, dueAmount, status: nextStatus, updatedAt: now }
              : i,
          ),
          auditLog: [
            makeAudit(cur, 'billing', `Recorded demo payment ${refCode}`, `₹${entry.amount.toLocaleString('en-IN')} on ${inv.refCode}.`, entry.id, refCode),
            ...cur.auditLog,
          ].slice(0, 200),
        };
      });
      get().pushToast({
        type: 'success',
        title: `Payment ${refCode} recorded`,
        message: 'Simulated local payment entry applied.',
      });
      return { ok: true, data: entry };
    },

    archiveInvoice: (id, archive) => {
      commit((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) => (i.id === id ? { ...i, archived: archive } : i)),
      }));
      return { ok: true };
    },

    restoreDatabase: (candidate) => {
      const check = validateDatabaseIntegrity(candidate);
      if (!check.valid) {
        return { ok: false, error: check.errors[0] || 'Backup failed integrity validation.' };
      }
      const next = candidate as AdSpaceDatabase;
      next.schemaVersion = SCHEMA_VERSION;
      saveDatabase(next);
      applyThemeClass(next.settings.theme);
      set(next);
      get().pushToast({ type: 'success', title: 'Backup restored', message: 'Validated and saved locally.' });
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = createSeedDatabase();
      saveDatabase(fresh);
      applyThemeClass(fresh.settings.theme);
      set(fresh);
      get().pushToast({ type: 'info', title: 'Demo data reset', message: 'Restored default Tamil Nadu seed dataset.' });
    },
  };
});

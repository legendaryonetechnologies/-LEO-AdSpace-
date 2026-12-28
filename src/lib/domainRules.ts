import { parseISO, isValid, max, min, differenceInCalendarDays } from 'date-fns';
import type {
  AdSpaceDatabase,
  Booking,
  Invoice,
  InvoiceExtraItem,
  MediaSite,
  PaymentEntry,
  Proposal,
} from '../types/domain';
import { calcInclusiveDays, normalizeDimensions, roundCurrency } from './format';

export interface DateRange {
  startDate: string;
  endDate: string;
}

export function dateRangesOverlap(a: DateRange, b: DateRange): boolean {
  const aStart = parseISO(a.startDate);
  const aEnd = parseISO(a.endDate);
  const bStart = parseISO(b.startDate);
  const bEnd = parseISO(b.endDate);
  if (!isValid(aStart) || !isValid(aEnd) || !isValid(bStart) || !isValid(bEnd)) {
    return false;
  }
  return aStart <= bEnd && bStart <= aEnd;
}

export function overlapDays(a: DateRange, b: DateRange): number {
  if (!dateRangesOverlap(a, b)) return 0;
  const start = max([parseISO(a.startDate), parseISO(b.startDate)]);
  const end = min([parseISO(a.endDate), parseISO(b.endDate)]);
  return Math.max(0, differenceInCalendarDays(end, start) + 1);
}

export function findBookingConflicts(
  bookings: Booking[],
  siteId: string,
  startDate: string,
  endDate: string,
  excludeBookingId?: string,
): Booking[] {
  return bookings.filter((b) => {
    if (b.archived) return false;
    if (excludeBookingId && b.id === excludeBookingId) return false;
    if (b.siteId !== siteId) return false;
    if (b.bookingStatus === 'Cancelled' || b.bookingStatus === 'Completed') {
      return false;
    }
    return dateRangesOverlap(
      { startDate, endDate },
      { startDate: b.startDate, endDate: b.endDate },
    );
  });
}

export interface ProposalCalculation {
  bookedDays: number;
  baseAmount: number;
  productionCharge: number;
  discount: number;
  totalAmount: number;
  effectiveDailyRate: number;
}

export function calculateProposalQuote(
  startDate: string,
  endDate: string,
  ratePerDay: number,
  productionCharge: number,
  discount: number,
): ProposalCalculation {
  const bookedDays = calcInclusiveDays(startDate, endDate);
  const safeRate = Math.max(0, Number(ratePerDay) || 0);
  const safeProd = Math.max(0, Number(productionCharge) || 0);
  const baseAmount = roundCurrency(bookedDays * safeRate);
  const gross = roundCurrency(baseAmount + safeProd);
  const safeDiscount = Math.min(Math.max(0, Number(discount) || 0), gross);
  const totalAmount = roundCurrency(gross - safeDiscount);
  const effectiveDailyRate = bookedDays > 0 ? roundCurrency(totalAmount / bookedDays) : 0;

  return {
    bookedDays,
    baseAmount,
    productionCharge: roundCurrency(safeProd),
    discount: roundCurrency(safeDiscount),
    totalAmount,
    effectiveDailyRate,
  };
}

export interface InvoiceCalculation {
  baseAmount: number;
  extrasTotal: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
}

export function calculateInvoiceTotals(
  bookedDays: number,
  ratePerDay: number,
  productionCharge: number,
  discount: number,
  extras: InvoiceExtraItem[],
  taxPercent: number,
): InvoiceCalculation {
  const safeDays = Math.max(0, Number(bookedDays) || 0);
  const safeRate = Math.max(0, Number(ratePerDay) || 0);
  const safeProd = Math.max(0, Number(productionCharge) || 0);
  const baseAmount = roundCurrency(safeDays * safeRate);
  const extrasTotal = roundCurrency(
    extras.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
  );
  const gross = roundCurrency(baseAmount + safeProd + extrasTotal);
  const safeDiscount = Math.min(Math.max(0, Number(discount) || 0), gross);
  const subtotal = roundCurrency(gross - safeDiscount);
  const safeTaxPct = Math.max(0, Number(taxPercent) || 0);
  const taxAmount = roundCurrency(subtotal * (safeTaxPct / 100));
  const totalAmount = roundCurrency(subtotal + taxAmount);

  return { baseAmount, extrasTotal, subtotal, taxAmount, totalAmount };
}

export function deriveInvoicePaidAndDue(
  invoice: Invoice,
  payments: PaymentEntry[],
): { paidAmount: number; dueAmount: number } {
  const paid = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amount, 0);
  const paidAmount = roundCurrency(Math.max(0, paid));
  const dueAmount =
    invoice.status === 'Voided' || invoice.status === 'Reversed'
      ? 0
      : roundCurrency(Math.max(0, invoice.totalAmount - paidAmount));
  return { paidAmount, dueAmount };
}

export function checkDimensionsMatch(
  artworkDim: string,
  expectedDim: string,
): boolean {
  if (!artworkDim || !expectedDim) return false;
  return normalizeDimensions(artworkDim) === normalizeDimensions(expectedDim);
}

export function calcSiteOccupancyPct(
  sites: MediaSite[],
  bookings: Booking[],
  periodStart: string,
  periodEnd: string,
): {
  occupancyPct: number;
  bookedSiteDays: number;
  totalSiteDays: number;
  bookedSitesCount: number;
} {
  const activeSites = sites.filter((s) => !s.archived && s.status !== 'Archived');
  const days = calcInclusiveDays(periodStart, periodEnd);
  if (activeSites.length === 0 || days === 0) {
    return { occupancyPct: 0, bookedSiteDays: 0, totalSiteDays: 0, bookedSitesCount: 0 };
  }
  const totalSiteDays = activeSites.length * days;
  const activeSiteIds = new Set(activeSites.map((s) => s.id));
  const bookedSitesSet = new Set<string>();
  let bookedSiteDays = 0;

  for (const b of bookings) {
    if (b.archived || b.bookingStatus === 'Cancelled') continue;
    if (!activeSiteIds.has(b.siteId)) continue;
    const ov = overlapDays(
      { startDate: b.startDate, endDate: b.endDate },
      { startDate: periodStart, endDate: periodEnd },
    );
    if (ov > 0) {
      bookedSiteDays += ov;
      bookedSitesSet.add(b.siteId);
    }
  }

  // Cap at totalSiteDays in case historical overlapping legacy entries existed
  const cappedDays = Math.min(bookedSiteDays, totalSiteDays);
  const occupancyPct = roundCurrency((cappedDays / totalSiteDays) * 100);
  return {
    occupancyPct,
    bookedSiteDays: cappedDays,
    totalSiteDays,
    bookedSitesCount: bookedSitesSet.size,
  };
}

export interface IntegrityValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    sites: number;
    clients: number;
    proposals: number;
    bookings: number;
    artworks: number;
    fieldRecords: number;
    invoices: number;
    payments: number;
  };
}

export function validateDatabaseIntegrity(data: unknown): IntegrityValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errors: ['Backup JSON must be a valid object.'],
      warnings,
      summary: {
        sites: 0,
        clients: 0,
        proposals: 0,
        bookings: 0,
        artworks: 0,
        fieldRecords: 0,
        invoices: 0,
        payments: 0,
      },
    };
  }

  const db = data as Partial<AdSpaceDatabase>;
  const requiredArrays: Array<keyof AdSpaceDatabase> = [
    'sites',
    'clients',
    'proposals',
    'bookings',
    'artworks',
    'fieldRecords',
    'invoices',
    'payments',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      errors.push(`Missing or invalid collection: "${String(key)}" must be an array.`);
    }
  }

  if (typeof db.schemaVersion !== 'number') {
    errors.push('Missing numeric schemaVersion.');
  }

  if (!db.settings || typeof db.settings !== 'object') {
    errors.push('Missing settings object.');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      summary: {
        sites: Array.isArray(db.sites) ? db.sites.length : 0,
        clients: Array.isArray(db.clients) ? db.clients.length : 0,
        proposals: Array.isArray(db.proposals) ? db.proposals.length : 0,
        bookings: Array.isArray(db.bookings) ? db.bookings.length : 0,
        artworks: Array.isArray(db.artworks) ? db.artworks.length : 0,
        fieldRecords: Array.isArray(db.fieldRecords) ? db.fieldRecords.length : 0,
        invoices: Array.isArray(db.invoices) ? db.invoices.length : 0,
        payments: Array.isArray(db.payments) ? db.payments.length : 0,
      },
    };
  }

  const sites = db.sites as MediaSite[];
  const clients = db.clients as AdSpaceDatabase['clients'];
  const proposals = db.proposals as Proposal[];
  const bookings = db.bookings as Booking[];
  const artworks = db.artworks as AdSpaceDatabase['artworks'];
  const fieldRecords = db.fieldRecords as AdSpaceDatabase['fieldRecords'];
  const invoices = db.invoices as Invoice[];
  const payments = db.payments as PaymentEntry[];

  const siteIds = new Set(sites.map((s) => s.id));
  const clientIds = new Set(clients.map((c) => c.id));
  const bookingIds = new Set(bookings.map((b) => b.id));
  const invoiceIds = new Set(invoices.map((i) => i.id));

  // Duplicate refCode checks
  const checkDupRef = (label: string, items: Array<{ refCode?: string }>) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (!item.refCode) {
        errors.push(`${label} record is missing refCode.`);
        continue;
      }
      if (seen.has(item.refCode)) {
        errors.push(`Duplicate reference code "${item.refCode}" in ${label}.`);
      }
      seen.add(item.refCode);
    }
  };

  checkDupRef('sites', sites);
  checkDupRef('clients', clients);
  checkDupRef('proposals', proposals);
  checkDupRef('bookings', bookings);
  checkDupRef('artworks', artworks);
  checkDupRef('fieldRecords', fieldRecords);
  checkDupRef('invoices', invoices);
  checkDupRef('payments', payments);

  for (const p of proposals) {
    if (!siteIds.has(p.siteId)) {
      errors.push(`Proposal ${p.refCode} references missing siteId "${p.siteId}".`);
    }
    if (!clientIds.has(p.clientId)) {
      errors.push(`Proposal ${p.refCode} references missing clientId "${p.clientId}".`);
    }
  }

  for (const b of bookings) {
    if (!siteIds.has(b.siteId)) {
      errors.push(`Booking ${b.refCode} references missing siteId "${b.siteId}".`);
    }
    if (!clientIds.has(b.clientId)) {
      errors.push(`Booking ${b.refCode} references missing clientId "${b.clientId}".`);
    }
    if (calcInclusiveDays(b.startDate, b.endDate) === 0) {
      errors.push(`Booking ${b.refCode} has an invalid date range (${b.startDate} to ${b.endDate}).`);
    }
  }

  for (const a of artworks) {
    if (!bookingIds.has(a.bookingId)) {
      warnings.push(`Artwork ${a.refCode} references missing bookingId "${a.bookingId}".`);
    }
    if (!siteIds.has(a.siteId)) {
      warnings.push(`Artwork ${a.refCode} references missing siteId "${a.siteId}".`);
    }
  }

  for (const f of fieldRecords) {
    if (!siteIds.has(f.siteId)) {
      errors.push(`Field record ${f.refCode} references missing siteId "${f.siteId}".`);
    }
    if (!bookingIds.has(f.bookingId)) {
      warnings.push(`Field record ${f.refCode} references missing bookingId "${f.bookingId}".`);
    }
  }

  for (const inv of invoices) {
    if (!clientIds.has(inv.clientId)) {
      errors.push(`Invoice ${inv.refCode} references missing clientId "${inv.clientId}".`);
    }
    if (!siteIds.has(inv.siteId)) {
      errors.push(`Invoice ${inv.refCode} references missing siteId "${inv.siteId}".`);
    }
  }

  for (const pay of payments) {
    if (!invoiceIds.has(pay.invoiceId)) {
      errors.push(`Payment ${pay.refCode} references missing invoiceId "${pay.invoiceId}".`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      sites: sites.length,
      clients: clients.length,
      proposals: proposals.length,
      bookings: bookings.length,
      artworks: artworks.length,
      fieldRecords: fieldRecords.length,
      invoices: invoices.length,
      payments: payments.length,
    },
  };
}

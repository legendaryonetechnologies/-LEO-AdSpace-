import { describe, expect, it } from 'vitest';
import {
  calculateInvoiceTotals,
  calculateProposalQuote,
  calcSiteOccupancyPct,
  checkDimensionsMatch,
  dateRangesOverlap,
  deriveInvoicePaidAndDue,
  findBookingConflicts,
  validateDatabaseIntegrity,
} from './domainRules';
import { createSeedDatabase } from '../data/seedData';
import type { Booking, Invoice } from '../types/domain';

describe('LEO AdSpace domain rules', () => {
  it('detects overlapping date ranges accurately', () => {
    expect(
      dateRangesOverlap(
        { startDate: '2027-01-01', endDate: '2027-01-10' },
        { startDate: '2027-01-10', endDate: '2027-01-15' },
      ),
    ).toBe(true);
    expect(
      dateRangesOverlap(
        { startDate: '2027-01-01', endDate: '2027-01-10' },
        { startDate: '2027-01-11', endDate: '2027-01-20' },
      ),
    ).toBe(false);
  });

  it('ignores cancelled bookings when checking site conflicts', () => {
    const sample: Booking[] = [
      {
        id: 'b1',
        refCode: 'BKG-100',
        siteId: 'site-1',
        clientId: 'cl-1',
        campaignName: 'Cancelled Campaign',
        startDate: '2027-02-01',
        endDate: '2027-02-10',
        installationDate: '2027-01-31',
        removalDate: '2027-02-11',
        bookingStatus: 'Cancelled',
        ownerName: 'Demo',
        ratePerDaySnapshot: 5000,
        productionChargeSnapshot: 0,
        discountSnapshot: 0,
        notes: '',
        history: [],
        archived: false,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'b2',
        refCode: 'BKG-101',
        siteId: 'site-1',
        clientId: 'cl-1',
        campaignName: 'Active Campaign',
        startDate: '2027-02-05',
        endDate: '2027-02-15',
        installationDate: '2027-02-04',
        removalDate: '2027-02-16',
        bookingStatus: 'Confirmed',
        ownerName: 'Demo',
        ratePerDaySnapshot: 5000,
        productionChargeSnapshot: 0,
        discountSnapshot: 0,
        notes: '',
        history: [],
        archived: false,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const conflicts = findBookingConflicts(sample, 'site-1', '2027-02-01', '2027-02-07');
    expect(conflicts.map((c) => c.refCode)).toEqual(['BKG-101']);
  });

  it('calculates proposal quote totals with inclusive days and clamped discount', () => {
    const res = calculateProposalQuote('2027-01-01', '2027-01-10', 5000, 10000, 4000);
    expect(res.bookedDays).toBe(10);
    expect(res.baseAmount).toBe(50000);
    expect(res.totalAmount).toBe(56000);

    const clamped = calculateProposalQuote('2027-01-01', '2027-01-02', 1000, 0, 99999);
    expect(clamped.totalAmount).toBe(0);
  });

  it('calculates invoice totals with extras and tax', () => {
    const calc = calculateInvoiceTotals(
      20,
      6000,
      10000,
      5000,
      [{ id: 'e1', label: 'Night mounting', amount: 5000 }],
      18,
    );
    expect(calc.baseAmount).toBe(120000);
    expect(calc.extrasTotal).toBe(5000);
    expect(calc.subtotal).toBe(130000);
    expect(calc.taxAmount).toBe(23400);
    expect(calc.totalAmount).toBe(153400);

    const fakeInv = { id: 'inv-x', totalAmount: 153400, status: 'Posted' } as Invoice;
    const derived = deriveInvoicePaidAndDue(fakeInv, [
      { id: 'p1', refCode: 'PAY-1', invoiceId: 'inv-x', date: '2027-01-05', amount: 50000, method: 'UPI Demo', referenceNote: '', recordedBy: '', createdAt: '' },
    ]);
    expect(derived.paidAmount).toBe(50000);
    expect(derived.dueAmount).toBe(103400);
  });

  it('normalizes dimensions before checking artwork matches', () => {
    expect(checkDimensionsMatch('40 ft × 20 ft', '40ftx20ft')).toBe(true);
    expect(checkDimensionsMatch('20 ft × 12 ft', '24 ft × 14 ft')).toBe(false);
  });

  it('validates the seed database and rejects corrupted backups', () => {
    const seed = createSeedDatabase();
    const ok = validateDatabaseIntegrity(seed);
    expect(ok.valid).toBe(true);
    expect(ok.errors).toHaveLength(0);

    const occ = calcSiteOccupancyPct(seed.sites, seed.bookings, '2026-12-28', '2027-01-26');
    expect(occ.occupancyPct).toBeGreaterThan(0);
    expect(occ.occupancyPct).toBeLessThanOrEqual(100);

    const bad = {
      ...seed,
      sites: [...seed.sites, { ...seed.sites[0], id: 'dup-id' }],
    };
    const badRes = validateDatabaseIntegrity(bad);
    expect(badRes.valid).toBe(false);
    expect(badRes.errors.some((e) => e.includes('Duplicate reference code'))).toBe(true);
  });
});

export type DemoRole =
  | 'media_owner'
  | 'sales_manager'
  | 'campaign_coordinator'
  | 'field_staff'
  | 'accounts_user';

export interface RoleDefinition {
  id: DemoRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

export type SiteAvailability =
  | 'Available'
  | 'Booked'
  | 'On Hold'
  | 'Maintenance'
  | 'Archived';

export type SiteStatus = 'Active' | 'Under Review' | 'Maintenance' | 'Archived';

export interface RevisionEntry {
  id: string;
  version: string;
  timestamp: string;
  actor: string;
  role: DemoRole;
  summary: string;
  snapshot?: Record<string, unknown>;
}

export interface MediaSite {
  id: string;
  refCode: string;
  title: string;
  format: string;
  locationLabel: string;
  branch: string;
  dimensions: string;
  widthFt: number;
  heightFt: number;
  illumination: 'Frontlit' | 'Backlit' | 'Non-lit' | 'Digital LED';
  visibilityNotes: string;
  imageRef: string;
  imageLabel: string;
  ownershipLabel: string;
  ratePerDay: number;
  productionChargeDefault: number;
  availability: SiteAvailability;
  status: SiteStatus;
  archived: boolean;
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ClientRecord {
  id: string;
  refCode: string;
  alias: string;
  contactLabel: string;
  phoneDemo: string;
  emailDemo: string;
  city: string;
  industry: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProposalStatus =
  | 'Draft'
  | 'Sent'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected'
  | 'Expired'
  | 'Archived';

export interface ProposalLineItem {
  id: string;
  siteId: string;
  startDate: string;
  endDate: string;
  bookedDays: number;
  ratePerDay: number;
  productionCharge: number;
  discount: number;
  lineTotal: number;
}

export interface AcceptedPriceSnapshot {
  acceptedAt: string;
  acceptedBy: string;
  siteId: string;
  siteRefCode: string;
  siteTitle: string;
  dimensions: string;
  startDate: string;
  endDate: string;
  bookedDays: number;
  ratePerDay: number;
  productionCharge: number;
  discount: number;
  baseAmount: number;
  totalAmount: number;
}

export interface Proposal {
  id: string;
  refCode: string;
  clientId: string;
  campaignObjective: string;
  siteId: string;
  startDate: string;
  endDate: string;
  bookedDays: number;
  ratePerDay: number;
  productionCharge: number;
  discount: number;
  totalAmount: number;
  comparisonItems: ProposalLineItem[];
  status: ProposalStatus;
  acceptedSnapshot?: AcceptedPriceSnapshot;
  reviewNotes: string;
  ownerName: string;
  revisions: RevisionEntry[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus =
  | 'Hold'
  | 'Confirmed'
  | 'Active'
  | 'Completed'
  | 'Cancelled'
  | 'Rebooked';

export interface BookingHistoryItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  fromStatus?: BookingStatus;
  toStatus?: BookingStatus;
  detail: string;
}

export interface Booking {
  id: string;
  refCode: string;
  siteId: string;
  proposalId?: string;
  clientId: string;
  campaignName: string;
  startDate: string;
  endDate: string;
  installationDate: string;
  removalDate: string;
  bookingStatus: BookingStatus;
  ownerName: string;
  holdExpiresAt?: string;
  ratePerDaySnapshot: number;
  productionChargeSnapshot: number;
  discountSnapshot: number;
  notes: string;
  history: BookingHistoryItem[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ArtworkApprovalStatus =
  | 'Pending'
  | 'Changes Requested'
  | 'Approved'
  | 'Rejected';

export interface ArtworkVersionSnapshot {
  id: string;
  version: string;
  fileName: string;
  dimensions: string;
  fileFormat: string;
  reviewNotes: string;
  status: ArtworkApprovalStatus;
  updatedAt: string;
  updatedBy: string;
}

export interface ArtworkRecord {
  id: string;
  refCode: string;
  bookingId: string;
  siteId: string;
  campaignName: string;
  artworkVersion: string;
  fileName: string;
  fileFormat: string;
  localPreviewRef: string;
  dimensions: string;
  expectedDimensions: string;
  reviewNotes: string;
  clientApproval: ArtworkApprovalStatus;
  approvedDate?: string;
  approvedBy?: string;
  locked: boolean;
  versionHistory: ArtworkVersionSnapshot[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FieldTaskType =
  | 'Installation'
  | 'Inspection'
  | 'Removal'
  | 'Rectification';

export type FieldTaskStatus =
  | 'Scheduled'
  | 'In Progress'
  | 'Documented'
  | 'Issue Flagged'
  | 'Completed'
  | 'Cancelled';

export interface FieldRecord {
  id: string;
  refCode: string;
  siteId: string;
  bookingId: string;
  campaignName: string;
  taskType: FieldTaskType;
  assignedWorker: string;
  visitDate: string;
  status: FieldTaskStatus;
  proofFileRef: string;
  proofFileLabel: string;
  issueNote: string;
  removalTaskId?: string;
  linkedInstallationId?: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus =
  | 'Draft'
  | 'Posted'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue'
  | 'Voided'
  | 'Reversed';

export interface InvoiceExtraItem {
  id: string;
  label: string;
  amount: number;
}

export interface Invoice {
  id: string;
  refCode: string;
  bookingId: string;
  proposalId?: string;
  clientId: string;
  siteId: string;
  campaignName: string;
  bookedDays: number;
  ratePerDay: number;
  baseAmount: number;
  productionCharge: number;
  discount: number;
  extras: InvoiceExtraItem[];
  extrasTotal: number;
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  renewalProspectDate?: string;
  notes: string;
  reversalReason?: string;
  revisions: RevisionEntry[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod =
  | 'NEFT/RTGS Demo'
  | 'UPI Demo'
  | 'Cheque Demo'
  | 'Bank Transfer Demo';

export interface PaymentEntry {
  id: string;
  refCode: string;
  invoiceId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  referenceNote: string;
  recordedBy: string;
  isReversal?: boolean;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: DemoRole;
  module:
    | 'sites'
    | 'clients'
    | 'proposals'
    | 'bookings'
    | 'artwork'
    | 'installations'
    | 'billing'
    | 'settings'
    | 'system';
  action: string;
  entityId?: string;
  entityRef?: string;
  details: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  linkTo: string;
  createdAt: string;
  read: boolean;
}

export interface NumberingFormats {
  sitePrefix: string;
  clientPrefix: string;
  proposalPrefix: string;
  bookingPrefix: string;
  artworkPrefix: string;
  fieldPrefix: string;
  invoicePrefix: string;
  paymentPrefix: string;
}

export interface Dictionaries {
  formats: string[];
  locations: string[];
  branches: string[];
  ownershipLabels: string[];
  fieldWorkers: string[];
  industries: string[];
}

export interface BusinessRules {
  defaultTaxPercent: number;
  holdDurationDays: number;
  defaultPaymentDueDays: number;
  requireApprovedArtworkBeforeActive: boolean;
  allowDiscountAbovePercent: number;
  currencyCode: string;
  currencySymbol: string;
  dateFormat: 'dd MMM yyyy' | 'dd/MM/yyyy' | 'yyyy-MM-dd';
  workingHours: string;
}

export interface AppSettings {
  companyName: string;
  brandSubtitle: string;
  tagline: string;
  addressLine: string;
  cityState: string;
  phoneDemo: string;
  emailDemo: string;
  gstLabelDemo: string;
  invoiceFooterNote: string;
  printShowLogo: boolean;
  notificationsEnabled: boolean;
  theme: 'light' | 'dark';
  numbering: NumberingFormats;
  dictionaries: Dictionaries;
  rules: BusinessRules;
}

export interface AdSpaceDatabase {
  schemaVersion: number;
  initializedAt: string;
  lastUpdatedAt: string;
  activeRole: DemoRole;
  sites: MediaSite[];
  clients: ClientRecord[];
  proposals: Proposal[];
  bookings: Booking[];
  artworks: ArtworkRecord[];
  fieldRecords: FieldRecord[];
  invoices: Invoice[];
  payments: PaymentEntry[];
  auditLog: AuditEntry[];
  notifications: AppNotification[];
  settings: AppSettings;
}

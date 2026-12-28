import type { DemoRole, RoleDefinition } from '../types/domain';

export const ROLES: RoleDefinition[] = [
  {
    id: 'media_owner',
    label: 'Media Owner (Admin Demo)',
    shortLabel: 'Media Owner',
    description: 'Full operational access, rate overrides, approvals, billing, and configuration.',
    badgeColor: 'bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200',
  },
  {
    id: 'sales_manager',
    label: 'Sales Manager',
    shortLabel: 'Sales Manager',
    description: 'Manages sites (read), clients, proposals, quotes, holds, and renewals.',
    badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
  },
  {
    id: 'campaign_coordinator',
    label: 'Campaign Coordinator',
    shortLabel: 'Coordinator',
    description: 'Schedules bookings, resolves overlaps, manages artwork approvals, and dispatches tasks.',
    badgeColor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  },
  {
    id: 'field_staff',
    label: 'Field Staff Demo',
    shortLabel: 'Field Staff',
    description: 'Updates installation, inspection, and removal documentation and proof file references.',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  },
  {
    id: 'accounts_user',
    label: 'Accounts User',
    shortLabel: 'Accounts',
    description: 'Generates invoices, posts charges, records local payments, reversals, and financial reports.',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  },
];

export type PermissionAction =
  | 'sites:read'
  | 'sites:write'
  | 'sites:archive'
  | 'clients:read'
  | 'clients:write'
  | 'proposals:read'
  | 'proposals:write'
  | 'proposals:approve'
  | 'bookings:read'
  | 'bookings:write'
  | 'bookings:cancel'
  | 'artwork:read'
  | 'artwork:write'
  | 'artwork:approve'
  | 'installations:read'
  | 'installations:write'
  | 'billing:read'
  | 'billing:write'
  | 'billing:reverse'
  | 'reports:read'
  | 'reports:export'
  | 'settings:manage';

const ROLE_MATRIX: Record<DemoRole, PermissionAction[]> = {
  media_owner: [
    'sites:read',
    'sites:write',
    'sites:archive',
    'clients:read',
    'clients:write',
    'proposals:read',
    'proposals:write',
    'proposals:approve',
    'bookings:read',
    'bookings:write',
    'bookings:cancel',
    'artwork:read',
    'artwork:write',
    'artwork:approve',
    'installations:read',
    'installations:write',
    'billing:read',
    'billing:write',
    'billing:reverse',
    'reports:read',
    'reports:export',
    'settings:manage',
  ],
  sales_manager: [
    'sites:read',
    'clients:read',
    'clients:write',
    'proposals:read',
    'proposals:write',
    'proposals:approve',
    'bookings:read',
    'bookings:write',
    'artwork:read',
    'installations:read',
    'billing:read',
    'reports:read',
    'reports:export',
  ],
  campaign_coordinator: [
    'sites:read',
    'sites:write',
    'clients:read',
    'proposals:read',
    'bookings:read',
    'bookings:write',
    'bookings:cancel',
    'artwork:read',
    'artwork:write',
    'artwork:approve',
    'installations:read',
    'installations:write',
    'billing:read',
    'reports:read',
    'reports:export',
  ],
  field_staff: [
    'sites:read',
    'bookings:read',
    'artwork:read',
    'installations:read',
    'installations:write',
  ],
  accounts_user: [
    'sites:read',
    'clients:read',
    'proposals:read',
    'bookings:read',
    'installations:read',
    'billing:read',
    'billing:write',
    'billing:reverse',
    'reports:read',
    'reports:export',
  ],
};

export function canPerform(role: DemoRole, action: PermissionAction): boolean {
  return ROLE_MATRIX[role]?.includes(action) ?? false;
}

export function getRoleDefinition(role: DemoRole): RoleDefinition {
  return ROLES.find((r) => r.id === role) ?? ROLES[0];
}

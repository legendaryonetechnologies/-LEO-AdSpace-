import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CalendarRange,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  HardHat,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Menu,
  Moon,
  ReceiptIndianRupee,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { ToastContainer } from '../ui/Primitives';
import { useAdSpaceStore } from '../../store/useAdSpaceStore';
import { ROLES, getRoleDefinition } from '../../lib/permissions';
import { cn, formatDateTime } from '../../lib/format';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

export const AppShell: React.FC = () => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const setRole = useAdSpaceStore((s) => s.setRole);
  const theme = useAdSpaceStore((s) => s.settings.theme);
  const toggleTheme = useAdSpaceStore((s) => s.toggleTheme);
  const notifications = useAdSpaceStore((s) => s.notifications);
  const markAllRead = useAdSpaceStore((s) => s.markAllNotificationsRead);
  const markRead = useAdSpaceStore((s) => s.markNotificationRead);

  const sites = useAdSpaceStore((s) => s.sites);
  const clients = useAdSpaceStore((s) => s.clients);
  const proposals = useAdSpaceStore((s) => s.proposals);
  const bookings = useAdSpaceStore((s) => s.bookings);
  const artworks = useAdSpaceStore((s) => s.artworks);
  const fieldRecords = useAdSpaceStore((s) => s.fieldRecords);
  const invoices = useAdSpaceStore((s) => s.invoices);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingArtCount = artworks.filter(
    (a) => !a.archived && (a.clientApproval === 'Pending' || a.clientApproval === 'Changes Requested'),
  ).length;
  const openFieldCount = fieldRecords.filter(
    (f) => !f.archived && (f.status === 'Issue Flagged' || f.status === 'In Progress'),
  ).length;
  const dueInvoiceCount = invoices.filter(
    (i) => !i.archived && (i.status === 'Overdue' || i.status === 'Partially Paid' || i.status === 'Posted'),
  ).length;

  const navGroups: Array<{ heading: string; items: NavItem[] }> = [
    {
      heading: 'Overview',
      items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      heading: 'Operations',
      items: [
        { to: '/sites', label: 'Media Sites', icon: MapPin },
        { to: '/proposals', label: 'Clients & Proposals', icon: FileSpreadsheet },
        { to: '/bookings', label: 'Booking Calendar', icon: CalendarRange },
        { to: '/artwork', label: 'Artwork & Approval', icon: ImageIcon, badge: pendingArtCount || undefined },
        { to: '/installations', label: 'Field Records', icon: HardHat, badge: openFieldCount || undefined },
      ],
    },
    {
      heading: 'Finance & Control',
      items: [
        { to: '/billing', label: 'Billing & Ledger', icon: ReceiptIndianRupee, badge: dueInvoiceCount || undefined },
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{ label: string; meta: string; type: string; to: string }> = [];
    sites
      .filter((s) => `${s.refCode} ${s.title} ${s.locationLabel} ${s.format}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((s) =>
        out.push({ label: `${s.refCode} — ${s.title}`, meta: `${s.format} • ${s.locationLabel}`, type: 'Site', to: `/sites/${s.id}` }),
      );
    clients
      .filter((c) => `${c.refCode} ${c.alias} ${c.city}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) =>
        out.push({ label: `${c.refCode} — ${c.alias}`, meta: `${c.industry} • ${c.city}`, type: 'Client', to: `/proposals?tab=clients&client=${c.id}` }),
      );
    proposals
      .filter((p) => `${p.refCode} ${p.campaignObjective} ${p.status}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((p) =>
        out.push({ label: `${p.refCode} — ${p.campaignObjective}`, meta: p.status, type: 'Proposal', to: `/proposals/${p.id}` }),
      );
    bookings
      .filter((b) => `${b.refCode} ${b.campaignName} ${b.bookingStatus}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((b) =>
        out.push({ label: `${b.refCode} — ${b.campaignName}`, meta: `${b.startDate} → ${b.endDate}`, type: 'Booking', to: `/bookings/${b.id}` }),
      );
    artworks
      .filter((a) => `${a.refCode} ${a.campaignName} ${a.fileName}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((a) =>
        out.push({ label: `${a.refCode} — ${a.fileName}`, meta: a.clientApproval, type: 'Artwork', to: `/artwork/${a.id}` }),
      );
    fieldRecords
      .filter((f) => `${f.refCode} ${f.campaignName} ${f.taskType} ${f.assignedWorker}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((f) =>
        out.push({ label: `${f.refCode} — ${f.taskType}`, meta: `${f.status} • ${f.campaignName}`, type: 'Field', to: `/installations/${f.id}` }),
      );
    invoices
      .filter((i) => `${i.refCode} ${i.campaignName} ${i.status}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((i) =>
        out.push({ label: `${i.refCode} — ${i.campaignName}`, meta: i.status, type: 'Invoice', to: `/billing/${i.id}` }),
      );
    return out.slice(0, 12);
  }, [searchQuery, sites, clients, proposals, bookings, artworks, fieldRecords, invoices]);

  const roleDef = getRoleDefinition(activeRole);

  const renderSidebar = (isMobile = false) => (
    <aside
      className={cn(
        'no-print flex h-full flex-col bg-slate-900 text-slate-200 transition-all duration-200',
        isMobile ? 'w-68' : collapsed ? 'w-[74px]' : 'w-64',
      )}
    >
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-3.5">
        <NavLink to="/" className="min-w-0" onClick={() => setMobileOpen(false)}>
          <BrandLogo compact={!isMobile && collapsed} />
        </NavLink>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.heading}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.heading}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                        collapsed && !isMobile && 'justify-center px-2',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="rounded-full bg-brand-500/25 px-1.5 py-0.5 text-[10px] font-bold text-brand-200">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {(!collapsed || isMobile) && (
        <div className="border-t border-slate-800 p-3">
          <div className="rounded-lg bg-slate-800/80 p-2.5 text-[11px] text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-brand-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Simulated Demo Mode
            </div>
            <p className="mt-1 leading-snug text-slate-400">
              Frontend-only local browser storage. No live backend or transactions.
            </p>
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">{renderSidebar(false)}</div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">{renderSidebar(true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Search */}
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search sites, clients, bookings, artwork, invoices…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute top-full left-0 z-40 mt-1.5 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-500">
                      No records match &ldquo;{searchQuery}&rdquo;.
                    </div>
                  ) : (
                    <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                      {searchResults.map((res, idx) => (
                        <li key={`${res.type}-${idx}`}>
                          <button
                            type="button"
                            onMouseDown={() => {
                              navigate(res.to);
                              setSearchQuery('');
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-brand-50/70 dark:hover:bg-slate-800"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                {res.label}
                              </div>
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {res.meta}
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {res.type}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle light or dark theme"
              title="Toggle light/dark mode"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleOpen(false);
                }}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Work Queue & Alerts ({unreadCount})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
                      >
                        <CheckCheck className="h-3 w-3" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">No alerts</div>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            markRead(n.id);
                            setNotifOpen(false);
                            navigate(n.linkTo);
                          }}
                          className={cn(
                            'block w-full px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/70',
                            !n.read && 'bg-brand-50/40 dark:bg-brand-950/20',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {n.title}
                            </span>
                            {!n.read && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {n.message}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {formatDateTime(n.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                  {roleDef.shortLabel.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden leading-tight sm:block">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {roleDef.shortLabel}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Demo Role Switcher
                  </div>
                </div>
              </button>
              {roleOpen && (
                <div className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Switch Simulated Role
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Frontend-only demo controls (not real auth)
                    </div>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    {ROLES.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id);
                          setRoleOpen(false);
                        }}
                        className={cn(
                          'w-full rounded-lg px-2.5 py-2 text-left transition',
                          r.id === activeRole
                            ? 'bg-brand-50 ring-1 ring-brand-200 dark:bg-brand-950/50 dark:ring-brand-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {r.label}
                          </span>
                          {r.id === activeRole && (
                            <span className="text-[10px] font-bold text-brand-600 dark:text-brand-400">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <Outlet />
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};

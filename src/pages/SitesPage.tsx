import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAdSpaceStore } from '../store/useAdSpaceStore';
import type { MediaSite } from '../types/domain';
import { canPerform } from '../lib/permissions';
import { formatDate, formatINR } from '../lib/format';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
import { generateSiteIllustration } from '../lib/siteArtwork';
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

export const SitesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFormat = searchParams.get('format') || 'All';
  const openNewInitially = searchParams.get('new') === '1';

  const activeRole = useAdSpaceStore((s) => s.activeRole);
  const sites = useAdSpaceStore((s) => s.sites);
  const settings = useAdSpaceStore((s) => s.settings);
  const createSite = useAdSpaceStore((s) => s.createSite);
  const updateSite = useAdSpaceStore((s) => s.updateSite);
  const archiveSite = useAdSpaceStore((s) => s.archiveSite);
  const duplicateSite = useAdSpaceStore((s) => s.duplicateSite);
  const pushToast = useAdSpaceStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState(initialFormat);
  const [locationFilter, setLocationFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(openNewInitially);
  const [editingSite, setEditingSite] = useState<MediaSite | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    refCode: '',
    title: '',
    format: settings.dictionaries.formats[0] ?? 'Hoarding',
    locationLabel: settings.dictionaries.locations[0] ?? 'Chennai — Anna Salai',
    branch: settings.dictionaries.branches[0] ?? 'Chennai Metro',
    widthFt: 40,
    heightFt: 20,
    illumination: 'Frontlit' as MediaSite['illumination'],
    visibilityNotes: '',
    ownershipLabel: settings.dictionaries.ownershipLabels[0] ?? 'Owned Structure',
    ratePerDay: 5000,
    productionChargeDefault: 12000,
    status: 'Active' as MediaSite['status'],
    imageRef: '',
    imageLabel: '',
  });

  const canWrite = canPerform(activeRole, 'sites:write');
  const canArchive = canPerform(activeRole, 'sites:archive');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sites.filter((s) => {
      if (!showArchived && s.archived) return false;
      if (showArchived && !s.archived) return false;
      if (formatFilter !== 'All' && s.format !== formatFilter) return false;
      if (locationFilter !== 'All' && s.locationLabel !== locationFilter) return false;
      if (statusFilter !== 'All' && s.availability !== statusFilter && s.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${s.refCode} ${s.title} ${s.format} ${s.locationLabel} ${s.visibilityNotes} ${s.ownershipLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sites, showArchived, formatFilter, locationFilter, statusFilter, search]);

  const openCreate = () => {
    setEditingSite(null);
    setFormError('');
    setForm({
      refCode: '',
      title: '',
      format: settings.dictionaries.formats[0] ?? 'Hoarding',
      locationLabel: settings.dictionaries.locations[0] ?? 'Chennai — Anna Salai',
      branch: settings.dictionaries.branches[0] ?? 'Chennai Metro',
      widthFt: 40,
      heightFt: 20,
      illumination: 'Frontlit',
      visibilityNotes: '',
      ownershipLabel: settings.dictionaries.ownershipLabels[0] ?? 'Owned Structure',
      ratePerDay: 5000,
      productionChargeDefault: 12000,
      status: 'Active',
      imageRef: '',
      imageLabel: '',
    });
    setModalOpen(true);
  };

  const openEdit = (site: MediaSite) => {
    setEditingSite(site);
    setFormError('');
    setForm({
      refCode: site.refCode,
      title: site.title,
      format: site.format,
      locationLabel: site.locationLabel,
      branch: site.branch,
      widthFt: site.widthFt,
      heightFt: site.heightFt,
      illumination: site.illumination,
      visibilityNotes: site.visibilityNotes,
      ownershipLabel: site.ownershipLabel,
      ratePerDay: site.ratePerDay,
      productionChargeDefault: site.productionChargeDefault,
      status: site.status,
      imageRef: site.imageRef,
      imageLabel: site.imageLabel,
    });
    setModalOpen(true);
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError('Local preview image must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        imageRef: String(reader.result || ''),
        imageLabel: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (editingSite) {
      const res = updateSite(
        editingSite.id,
        {
          title: form.title,
          format: form.format,
          locationLabel: form.locationLabel,
          branch: form.branch,
          widthFt: Number(form.widthFt),
          heightFt: Number(form.heightFt),
          illumination: form.illumination,
          visibilityNotes: form.visibilityNotes,
          ownershipLabel: form.ownershipLabel,
          ratePerDay: Number(form.ratePerDay),
          productionChargeDefault: Number(form.productionChargeDefault),
          status: form.status,
          imageRef:
            form.imageRef ||
            generateSiteIllustration(
              form.format,
              form.title,
              form.locationLabel,
              `${form.widthFt} ft × ${form.heightFt} ft`,
            ),
          imageLabel: form.imageLabel || editingSite.imageLabel,
        },
        `Updated via Site Catalogue form (${form.widthFt} ft × ${form.heightFt} ft, ₹${form.ratePerDay}/day).`,
      );
      if (!res.ok) {
        setFormError(res.error || 'Could not update site.');
        return;
      }
      setModalOpen(false);
    } else {
      const res = createSite({
        refCode: form.refCode || undefined,
        title: form.title,
        format: form.format,
        locationLabel: form.locationLabel,
        branch: form.branch,
        widthFt: Number(form.widthFt),
        heightFt: Number(form.heightFt),
        illumination: form.illumination,
        visibilityNotes: form.visibilityNotes,
        ownershipLabel: form.ownershipLabel,
        ratePerDay: Number(form.ratePerDay),
        productionChargeDefault: Number(form.productionChargeDefault),
        status: form.status,
        imageRef: form.imageRef || undefined,
        imageLabel: form.imageLabel || undefined,
      });
      if (!res.ok) {
        setFormError(res.error || 'Could not create site.');
        return;
      }
      setModalOpen(false);
      if (searchParams.get('new')) {
        searchParams.delete('new');
        setSearchParams(searchParams, { replace: true });
      }
    }
  };

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = [
      'Site ID',
      'Title',
      'Format',
      'Location',
      'Branch',
      'Dimensions',
      'Illumination',
      'Ownership',
      'Rate/Day (INR)',
      'Availability',
      'Status',
      'Visibility Notes',
      'Updated',
    ];
    const rows = filtered.map((s) => [
      s.refCode,
      s.title,
      s.format,
      s.locationLabel,
      s.branch,
      s.dimensions,
      s.illumination,
      s.ownershipLabel,
      s.ratePerDay,
      s.availability,
      s.status,
      s.visibilityNotes,
      formatDate(s.updatedAt, settings.rules.dateFormat),
    ]);
    if (kind === 'csv') exportToCSV('leo-adspace-sites', headers, rows);
    else exportToExcel('leo-adspace-sites', 'Media Sites', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} sites (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Media Site Catalogue"
        subtitle="Site image inventory, dimensions, visibility notes, ownership labels, and daily rates."
        badge={`${filtered.length} sites`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Register Site
              </Button>
            )}
          </>
        }
      />

      <DemoNotice text="Site cards use local demo mockups or uploaded browser previews. No unverified audience reach estimates or live map tracking are displayed." />

      {/* Filter Bar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search site ID, title, location, visibility notes…"
              className={`${inputCls} pl-8 py-1.5 text-xs`}
            />
          </div>
          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Formats</option>
            {settings.dictionaries.formats.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Locations</option>
            {settings.dictionaries.locations.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="All">All Availability</option>
            <option value="Available">Available</option>
            <option value="Booked">Booked</option>
            <option value="On Hold">On Hold</option>
            <option value="Maintenance">Maintenance</option>
          </select>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              showArchived
                ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            {showArchived ? 'Viewing Archived' : 'Show Archived'}
          </button>
          <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              onClick={() => setViewMode('gallery')}
              className={`rounded-md p-1.5 ${viewMode === 'gallery' ? 'bg-white text-brand-600 shadow-xs dark:bg-slate-900' : 'text-slate-500'}`}
              title="Gallery View"
              aria-label="Gallery view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-brand-600 shadow-xs dark:bg-slate-900' : 'text-slate-500'}`}
              title="Table View"
              aria-label="Table view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title="No media sites match your filters"
          description="Try clearing search criteria or register a new outdoor advertising structure."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('');
                setFormatFilter('All');
                setLocationFilter('All');
                setStatusFilter('All');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((site) => (
            <Card key={site.id} className="group flex flex-col overflow-hidden transition hover:border-brand-300 hover:shadow-md dark:hover:border-brand-700">
              <Link to={`/sites/${site.id}`} className="relative block aspect-[16/9] overflow-hidden bg-slate-900">
                <img
                  src={site.imageRef}
                  alt={site.title}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                  <span className="rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-white">
                    {site.refCode}
                  </span>
                  <span className="rounded-md bg-brand-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {site.format}
                  </span>
                </div>
                <div className="absolute top-2.5 right-2.5">
                  <StatusBadge status={site.availability} />
                </div>
              </Link>
              <div className="flex flex-1 flex-col p-4">
                <Link to={`/sites/${site.id}`} className="text-sm font-bold text-slate-900 hover:text-brand-600 dark:text-white">
                  {site.title}
                </Link>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                  <span className="truncate">{site.locationLabel}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Dimensions</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{site.dimensions}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Rate / Day</div>
                    <div className="font-bold text-brand-700 dark:text-brand-300">
                      {formatINR(site.ratePerDay, settings.rules.currencySymbol)}
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {site.visibilityNotes || 'No visibility notes logged.'}
                </p>
                <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 mt-3 dark:border-slate-800">
                  <span className="truncate text-[11px] font-medium text-slate-500">
                    {site.ownershipLabel}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/sites/${site.id}`)} title="View details">
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {canWrite && (
                      <Button variant="ghost" size="sm" onClick={() => openEdit(site)} title="Edit site">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canWrite && (
                      <Button variant="ghost" size="sm" onClick={() => duplicateSite(site.id)} title="Duplicate site">
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canArchive && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => archiveSite(site.id, !site.archived)}
                        title={site.archived ? 'Restore site' : 'Archive site'}
                      >
                        {site.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Site ID</th>
                  <th className="px-4 py-3">Image</th>
                  <th className="px-4 py-3">Format & Title</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Dimensions</th>
                  <th className="px-4 py-3">Visibility Notes</th>
                  <th className="px-4 py-3 text-right">Rate/Day</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((site) => (
                  <tr key={site.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">
                      <Link to={`/sites/${site.id}`} className="hover:underline">{site.refCode}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <img src={site.imageRef} alt={site.title} className="h-9 w-16 rounded object-cover ring-1 ring-slate-200 dark:ring-slate-700" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{site.title}</div>
                      <div className="text-[11px] text-slate-500">{site.format} • {site.illumination}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{site.locationLabel}</td>
                    <td className="px-4 py-3 font-medium whitespace-nowrap">{site.dimensions}</td>
                    <td className="px-4 py-3 max-w-[220px] truncate text-slate-500">{site.visibilityNotes}</td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      {formatINR(site.ratePerDay, settings.rules.currencySymbol)}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={site.availability} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(site.updatedAt, settings.rules.dateFormat)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/sites/${site.id}`)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {canWrite && (
                          <Button variant="ghost" size="sm" onClick={() => openEdit(site)}>
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSite ? `Edit Media Site — ${editingSite.refCode}` : 'Register New Media Site'}
        subtitle="Define structure specs, dimensions, ownership label, and base daily rate."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label="Site ID / Code" hint="Leave blank to auto-generate">
              <input
                value={form.refCode}
                disabled={!!editingSite}
                onChange={(e) => setForm({ ...form, refCode: e.target.value })}
                placeholder="e.g., SITE-013"
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Site Title" required>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Velachery Bypass Hoarding Face A"
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Format" required>
              <select
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value })}
                className={inputCls}
              >
                {settings.dictionaries.formats.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Location Label" required>
              <select
                value={form.locationLabel}
                onChange={(e) => setForm({ ...form, locationLabel: e.target.value })}
                className={inputCls}
              >
                {settings.dictionaries.locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Branch / Zone" required>
              <select
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                className={inputCls}
              >
                {settings.dictionaries.branches.map((br) => (
                  <option key={br} value={br}>{br}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Ownership Label" required>
              <select
                value={form.ownershipLabel}
                onChange={(e) => setForm({ ...form, ownershipLabel: e.target.value })}
                className={inputCls}
              >
                {settings.dictionaries.ownershipLabels.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Width (ft)" required>
              <input
                type="number"
                min={1}
                required
                value={form.widthFt}
                onChange={(e) => setForm({ ...form, widthFt: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Height (ft)" required>
              <input
                type="number"
                min={1}
                required
                value={form.heightFt}
                onChange={(e) => setForm({ ...form, heightFt: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Illumination" required>
              <select
                value={form.illumination}
                onChange={(e) => setForm({ ...form, illumination: e.target.value as MediaSite['illumination'] })}
                className={inputCls}
              >
                <option value="Frontlit">Frontlit</option>
                <option value="Backlit">Backlit</option>
                <option value="Non-lit">Non-lit</option>
                <option value="Digital LED">Digital LED</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Status" required>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MediaSite['status'] })}
                className={inputCls}
              >
                <option value="Active">Active</option>
                <option value="Under Review">Under Review</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </FieldLabel>
            <FieldLabel label={`Rate per Day (${settings.rules.currencySymbol})`} required>
              <input
                type="number"
                min={0}
                step="50"
                required
                value={form.ratePerDay}
                onChange={(e) => setForm({ ...form, ratePerDay: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Default Production Charge (${settings.rules.currencySymbol})`}>
              <input
                type="number"
                min={0}
                step="100"
                value={form.productionChargeDefault}
                onChange={(e) => setForm({ ...form, productionChargeDefault: Number(e.target.value) })}
                className={inputCls}
              />
            </FieldLabel>
          </div>
          <FieldLabel label="Visibility Notes" hint="Manual observation notes only; no unverified reach claims.">
            <textarea
              rows={2}
              value={form.visibilityNotes}
              onChange={(e) => setForm({ ...form, visibilityNotes: e.target.value })}
              placeholder="Sightline direction, nearby junction, obstructions..."
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Local Image Preview (Optional)" hint="Stored locally in browser only; leave blank for generated format mockup.">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
            />
          </FieldLabel>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingSite ? 'Save Changes' : 'Register Site'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

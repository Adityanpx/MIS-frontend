import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Download,
  Factory,
  FilePenLine,
  FileText,
  Gauge,
  History,
  IndianRupee,
  LayoutGrid,
  LogOut,
  Receipt,
  Settings,
  SlidersHorizontal,
  Table2,
  UserRound,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { CommandItem, NavLink, NavSection } from '@/components/shell/types';
import type { ClientProfile, PlantAccess } from '@/lib/auth/types';
import { can } from '@/lib/permissions';

/** The 7 plant reports (PRD RPT-01…12). */
export const REPORTS = [
  { slug: 'monthly', label: 'Monthly report' },
  { slug: 'trend', label: 'Parameter Trends' },
  { slug: 'stock-ledger', label: 'Stock ledger' },
  { slug: 'cash-book', label: 'Cash book' },
  { slug: 'lab-compliance', label: 'Lab compliance' },
  { slug: 'submissions', label: 'Logsheet submissions' },
] as const;

/** /reports[/:slug]?plant=&type= — the reports live outside the plant; the plant is a filter. */
export function reportHref(slug: string | null, plantId?: string | null, type?: string | null): string {
  const q = new URLSearchParams();
  if (type) q.set('type', type);
  if (plantId) q.set('plant', plantId);
  const qs = q.toString();
  return `/reports${slug ? `/${slug}` : ''}${qs ? `?${qs}` : ''}`;
}

/** /mis?plant=&date= — the MIS report lives outside the plant; plant and date are filters. */
export function misHref(plantId?: string | null, date?: string | null): string {
  const q = new URLSearchParams();
  if (plantId) q.set('plant', plantId);
  if (date) q.set('date', date);
  const qs = q.toString();
  return `/mis${qs ? `?${qs}` : ''}`;
}

/**
 * MIS report + Reports: company-level pages (every role, filtered to the user's own plants). Reports has
 * no sidebar children: the report switcher tabs on the page itself already cover Monthly / Parameter
 * Trends / Stock ledger / Cash book / Lab compliance / Logsheet submissions, so listing them again here
 * only duplicated the same links.
 */
function reportingLinks(): NavLink[] {
  return [
    { label: 'MIS report', href: '/mis', icon: Table2 },
    { label: 'Reports', href: '/reports', icon: BarChart3 },
  ];
}

export function plantLinks(plant: PlantAccess): NavLink[] {
  const base = `/plants/${plant.plantId}`;
  const role = plant.role;
  const links: NavLink[] = [
    { label: 'Dashboard', href: `${base}/dashboard`, icon: Gauge },
    { label: 'Daily logsheet', href: `${base}/logsheet`, icon: ClipboardList },
    { label: 'PDF archive', href: `${base}/pdfs`, icon: FileText },
  ];
  if (can(role, 'corrections.manage'))
    links.push({ label: 'Corrections', href: `${base}/corrections`, icon: FilePenLine });
  if (can(role, 'settings.view'))
    links.push({ label: 'Plant settings', href: `${base}/settings`, icon: SlidersHorizontal });
  // Maintenance link (always visible; the page itself handles access)
  links.push({ label: 'Maintenance', href: `${base}/maintenance`, icon: Wrench });
  return links;
}

export function clientNav(
  profile: ClientProfile,
  plant: PlantAccess | null,
): { sections: NavSection[]; bottom: NavLink[] } {
  const isCA = profile.user.isClientAdmin;
  const isMgmt = profile.user.isManagement;

  // Management users get a stripped nav: Portfolio + plant list (read-only)
  if (isMgmt) {
    const plantChildren = profile.plants.map((p) => ({
      label: p.name,
      href: `/plants/${p.plantId}/dashboard`,
    }));
    const sections: NavSection[] = [
      {
        items: [
          { label: 'Portfolio', href: '/company/portfolio', icon: LayoutGrid },
          ...reportingLinks(),
          ...(plantChildren.length > 0
            ? [
                {
                  label: 'Plants',
                  href: '/plants',
                  icon: Factory,
                  children: plantChildren,
                } satisfies NavLink,
              ]
            : []),
        ],
      },
    ];
    return {
      sections,
      bottom: [{ label: 'My profile', href: '/profile', icon: UserRound }],
    };
  }

  const sections: NavSection[] = [{ items: [{ label: 'Overview', href: '/', icon: LayoutGrid, exact: true }] }];

  // Portfolio link for Client Admins (above plant section)
  if (isCA) {
    sections[0]!.items.push({ label: 'Portfolio', href: '/company/portfolio', icon: Factory });
  }
  sections[0]!.items.push(...reportingLinks());

  // O&M Billing & Payment: visible to everyone (Plant Managers and Client Admins)
  sections.push({
    title: 'Billing & Payment',
    items: [
      { label: 'Bills', href: '/om-billing/bills', icon: Receipt },
      { label: 'Payments', href: '/om-billing/payments', icon: IndianRupee },
      { label: 'Ledger', href: '/om-billing/ledger', icon: BookOpen },
    ],
  });

  if (plant) sections.push({ title: 'Plant', items: plantLinks(plant) });

  if (isCA) {
    sections.push({
      title: 'Company',
      items: [
        { label: 'Users & roles', href: '/company/users', icon: Users },
        { label: 'Company profile', href: '/company', icon: Building2, exact: true },
        {
          label: 'Billing',
          href: '/billing',
          icon: Wallet,
          children: [
            { label: 'Overview', href: '/billing', exact: true },
            { label: 'Invoices', href: '/billing/invoices' },
            { label: 'Payments & receipts', href: '/billing/payments' },
            { label: 'Subscriptions', href: '/billing/subscriptions' },
          ],
        },
        { label: 'Audit log', href: '/company/audit', icon: History },
        { label: 'Data export', href: '/company/export', icon: Download },
      ],
    });
  }

  return { sections, bottom: [{ label: 'My profile', href: '/profile', icon: Settings }] };
}

function reportingCommands(): CommandItem[] {
  return [
    { id: 'mis', group: 'Go to', label: 'MIS report', icon: Table2, href: '/mis', keywords: ['mis', 'report'] },
    { id: 'reports', group: 'Go to', label: 'Reports', icon: BarChart3, href: '/reports' },
    ...REPORTS.map((r) => ({
      id: `report-${r.slug}`,
      group: 'Reports',
      label: r.label,
      icon: BarChart3,
      href: `/reports/${r.slug}`,
      keywords: ['report'],
    })),
  ];
}

/** ⌘K items for the client area. */
export function clientCommands(profile: ClientProfile, onLogout: () => void): CommandItem[] {
  const items: CommandItem[] = [];

  if (profile.user.isManagement) {
    items.push(
      { id: 'portfolio', group: 'Go to', label: 'Portfolio', icon: LayoutGrid, href: '/company/portfolio' },
      ...reportingCommands(),
      { id: 'profile', group: 'Account', label: 'My profile', icon: UserRound, href: '/profile' },
      { id: 'logout', group: 'Account', label: 'Sign out', icon: LogOut, action: onLogout },
    );
    return items;
  }

  items.push({ id: 'home', group: 'Go to', label: 'Overview', icon: LayoutGrid, href: '/' });
  if (profile.user.isClientAdmin)
    items.push({ id: 'portfolio', group: 'Go to', label: 'Portfolio', icon: Factory, href: '/company/portfolio' });
  items.push(...reportingCommands());

  for (const p of profile.plants.filter((x) => x.setupStatus !== 'closed')) {
    for (const l of plantLinks(p)) {
      items.push({
        id: `${p.plantId}-${l.href}`,
        group: p.name,
        label: l.label,
        hint: p.code,
        icon: l.icon,
        href: l.href,
        keywords: [p.name, p.code],
      });
      for (const c of l.children ?? []) {
        items.push({
          id: `${p.plantId}-${c.href}`,
          group: p.name,
          label: c.label,
          hint: p.code,
          icon: l.icon,
          href: c.href,
          keywords: [p.name, 'report'],
        });
      }
    }
  }
  if (profile.user.isClientAdmin) {
    items.push(
      { id: 'users', group: 'Company', label: 'Users & roles', icon: Users, href: '/company/users' },
      { id: 'company', group: 'Company', label: 'Company profile', icon: Building2, href: '/company' },
      {
        id: 'billing',
        group: 'Company',
        label: 'Billing & invoices',
        icon: Wallet,
        href: '/billing',
        keywords: ['pay', 'invoice'],
      },
      { id: 'audit', group: 'Company', label: 'Audit log', icon: History, href: '/company/audit' },
    );
  }
  // O&M Billing (all roles)
  items.push(
    { id: 'om-bills', group: 'Billing & Payment', label: 'O&M Bills', icon: Receipt, href: '/om-billing/bills', keywords: ['bill', 'om', 'billing'] },
    { id: 'om-payments', group: 'Billing & Payment', label: 'O&M Payments', icon: IndianRupee, href: '/om-billing/payments', keywords: ['payment', 'om'] },
    { id: 'om-ledger', group: 'Billing & Payment', label: 'O&M Ledger', icon: BookOpen, href: '/om-billing/ledger', keywords: ['ledger', 'passbook'] },
  );

  items.push(
    { id: 'profile', group: 'Account', label: 'My profile', icon: UserRound, href: '/profile' },
    { id: 'logout', group: 'Account', label: 'Sign out', icon: LogOut, action: onLogout },
  );
  return items;
}

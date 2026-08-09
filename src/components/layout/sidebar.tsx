'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  CheckSquare,
  Calendar,
  Clock,
  DollarSign,
  BookOpen,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  PanelLeft,
  X,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

interface NavItem {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  shortcut?: string;
}

const sections: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Overview',
    items: [{ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Workspace',
    items: [
      { name: 'Clients', href: '/clients', icon: Users },
      { name: 'Projects', href: '/projects', icon: FolderKanban },
      { name: 'Tasks', href: '/tasks', icon: CheckSquare },
    ],
  },
  {
    label: 'Plan & Track',
    items: [
      { name: 'Calendar', href: '/calendar', icon: Calendar },
      { name: 'Time Tracker', href: '/time-tracker', icon: Clock },
    ],
  },
  {
    label: 'Business',
    items: [
      { name: 'Finance', href: '/finance', icon: DollarSign },
      { name: 'Knowledge Hub', href: '/knowledge', icon: BookOpen },
      { name: 'Analytics', href: '/analytics', icon: BarChart3 },
    ],
  },
];

const bottomItems: NavItem[] = [{ name: 'Settings', href: '/settings', icon: Settings }];

function NavLink({
  item,
  pathname,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const isActive = pathname.startsWith(item.href);
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      aria-label={collapsed ? item.name : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-150',
        collapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2',
        isActive
          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
          : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'
      )}
    >
      <item.icon
        className={cn(
          'h-[18px] w-[18px] shrink-0 transition-colors',
          isActive ? 'text-sidebar-primary' : 'text-sidebar-foreground/60 group-hover:text-sidebar-foreground'
        )}
      />
      {!collapsed && <span className="truncate">{item.name}</span>}
      {/* Active indicator */}
      {isActive && (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-sidebar-primary" />
      )}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger render={link} />
      <TooltipContent side="right" sideOffset={10}>
        {item.name}
      </TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const pathname = usePathname();

  const content = (
    <>
      {/* Brand / workspace identity */}
      <div className={cn('flex h-16 items-center', collapsed ? 'justify-center px-2' : 'gap-3 px-5')}>
        <Link
          href="/dashboard"
          onClick={onMobileClose}
          className={cn('flex items-center gap-3', collapsed && 'justify-center')}
          aria-label="Freelancer CRM — Dashboard"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-semibold tracking-tight">Freelancer CRM</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">Personal business OS</p>
            </div>
          )}
        </Link>
      </div>

      {/* Mobile close */}
      <button
        type="button"
        onClick={onMobileClose}
        className="absolute right-3 top-4 rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground lg:hidden"
        aria-label="Close sidebar"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Main navigation */}
      <nav className={cn('flex-1 space-y-5 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-3')}>
        {sections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-foreground/40 uppercase">
                {section.label}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onMobileClose} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom: settings + collapse */}
      <div className={cn('space-y-0.5 border-t border-sidebar-border py-3', collapsed ? 'px-2' : 'px-3')}>
        {bottomItems.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onMobileClose} />
        ))}
        <div className={cn('hidden pt-2 lg:block', collapsed && 'flex justify-center')}>
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'w-full justify-start gap-3 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground',
              collapsed && 'w-9 justify-center px-0'
            )}
            onClick={onToggle}
          >
            {collapsed ? (
              <ChevronRight className="h-[18px] w-[18px]" />
            ) : (
              <>
                <PanelLeft className="h-[18px] w-[18px]" />
                <span>Collapse</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'relative hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 lg:flex',
          collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        {content}
      </aside>

      {/* Mobile drawer */}
      <div
        className={cn(
          'fixed inset-0 z-50 lg:hidden',
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        )}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <div
          onClick={onMobileClose}
          className={cn(
            'absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-200',
            mobileOpen ? 'opacity-100' : 'opacity-0'
          )}
        />
        <aside
          className={cn(
            'relative flex h-full w-[272px] max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-dialog transition-transform duration-300',
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          {content}
        </aside>
      </div>
    </>
  );
}

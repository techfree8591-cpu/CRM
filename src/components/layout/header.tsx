'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Bell,
  Moon,
  Sun,
  Monitor,
  LogOut,
  User,
  Settings,
  Menu,
  LayoutDashboard,
  CircleAlert,
  CalendarClock,
  CheckSquare,
  Wallet,
  Command,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useTheme } from '@/components/providers/theme-provider';
import { useAuth } from '@/components/providers/auth-provider';
import { useUIStore } from '@/stores/ui-store';
import { TimerPill } from '@/components/layout/timer-pill';
import { cn } from '@/lib/utils';

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/clients': 'Clients',
  '/projects': 'Projects',
  '/tasks': 'Tasks',
  '/calendar': 'Calendar',
  '/time-tracker': 'Time Tracker',
  '/finance': 'Finance',
  '/knowledge': 'Knowledge Hub',
  '/analytics': 'Analytics',
  '/settings': 'Settings',
};

/** A 1px divider used between header clusters. */
function HeaderDivider() {
  return <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />;
}

export function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const { setTheme, resolvedTheme } = useTheme();
  const { user, isLoading, signOut } = useAuth();
  const { openCommandPalette } = useUIStore();
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);

  const userInitials = user?.user_metadata?.full_name
    ? user.user_metadata.full_name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.slice(0, 2).toUpperCase() || '??';

  const displayName = user?.user_metadata?.full_name || user?.email || 'User';
  const displayEmail = user?.email || '';
  const avatarUrl = user?.user_metadata?.avatar_url;
  const currentPage = pageTitles[pathname] ?? '';

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-background/65 sm:gap-3 sm:px-5">
      {/* Mobile menu */}
      <button
        type="button"
        onClick={onMenuClick}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-[18px] w-[18px]" />
      </button>

      {/* Breadcrumb */}
      <div className="hidden min-w-0 items-center gap-1.5 lg:flex">
        <span className="truncate text-[13px] font-medium text-muted-foreground/70">
          Freelancer CRM
        </span>
        {currentPage && (
          <>
            <span className="text-muted-foreground/40">/</span>
            <span className="truncate text-[13px] font-medium text-foreground">
              {currentPage}
            </span>
          </>
        )}
      </div>
      <p className="truncate text-[13px] font-medium lg:hidden">
        {currentPage || 'Freelancer CRM'}
      </p>

      <HeaderDivider />

      {/* Global search — opens the command palette */}
      <button
        type="button"
        onClick={openCommandPalette}
        className={cn(
          'group flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-surface-1 px-2.5 text-[13px] text-muted-foreground transition-colors',
          'hover:border-border hover:bg-surface-2 hover:text-foreground',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:max-w-md'
        )}
        aria-label="Search (Cmd K)"
      >
        <Search className="h-3.5 w-3.5 shrink-0 opacity-70" />
        <span className="flex-1 truncate text-left">Search or jump to…</span>
        <kbd className="hidden items-center gap-0.5 rounded border border-border bg-surface-2 px-1 py-0.5 font-mono text-[10px] font-medium text-muted-foreground/80 sm:inline-flex">
          <Command className="h-2.5 w-2.5" />K
        </kbd>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <TimerPill />

        <HeaderDivider />

        {/* Theme toggle */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Change theme"
          >
            {resolvedTheme === 'dark' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setTheme('light')}>
              <Sun className="mr-2 h-4 w-4" />
              Light
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('dark')}>
              <Moon className="mr-2 h-4 w-4" />
              Dark
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('system')}>
              <Monitor className="mr-2 h-4 w-4" />
              System
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notifications — real shortcuts to attention areas */}
        <DropdownMenu open={notifOpen} onOpenChange={setNotifOpen}>
          <DropdownMenuTrigger
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-background" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Needs attention</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                render={<Link href="/finance" onClick={() => setNotifOpen(false)} />}
              >
                <CircleAlert className="mr-2 h-4 w-4 text-destructive" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">Overdue invoices</span>
                  <span className="text-xs text-muted-foreground">
                    Review unpaid and past-due invoices
                  </span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/tasks" onClick={() => setNotifOpen(false)} />}
              >
                <CheckSquare className="mr-2 h-4 w-4 text-primary" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">Tasks due</span>
                  <span className="text-xs text-muted-foreground">
                    Check due and overdue tasks
                  </span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/calendar" onClick={() => setNotifOpen(false)} />}
              >
                <CalendarClock className="mr-2 h-4 w-4 text-emerald-500" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">Upcoming deadlines</span>
                  <span className="text-xs text-muted-foreground">
                    Project deadlines and events
                  </span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/dashboard" onClick={() => setNotifOpen(false)} />}
              >
                <LayoutDashboard className="mr-2 h-4 w-4 text-amber-500" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">Today&apos;s priorities</span>
                  <span className="text-xs text-muted-foreground">AI-driven daily plan</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              render={<Link href="/finance" onClick={() => setNotifOpen(false)} />}
            >
              <Wallet className="mr-2 h-4 w-4" />
              View Finance
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Account menu"
          >
            <Avatar className="h-8 w-8 cursor-pointer ring-1 ring-border transition-shadow hover:ring-ring/50">
              <AvatarImage src={avatarUrl} alt={displayName} />
              <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
                {isLoading ? (
                  <span className="h-4 w-4 animate-pulse rounded-full bg-primary-foreground/30" />
                ) : (
                  userInitials
                )}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60" align="end">
            <div className="flex items-center gap-3 p-3">
              <Avatar className="h-10 w-10">
                <AvatarImage src={avatarUrl} alt={displayName} />
                <AvatarFallback className="bg-primary text-sm font-medium text-primary-foreground">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">{displayEmail}</p>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/settings" />}>
              <User className="mr-2 h-4 w-4" />
              Profile &amp; Preferences
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/settings" />}>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={signOut} variant="destructive">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

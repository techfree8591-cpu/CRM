'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { name: 'Overview', href: '/outreach' },
  { name: 'Leads', href: '/outreach/leads' },
  { name: 'Campaigns', href: '/outreach/campaigns' },
  { name: 'Inbox', href: '/outreach/inbox' },
  { name: 'Meetings', href: '/outreach/meetings' },
  { name: 'Personalizer', href: '/outreach/personalization' },
  { name: 'Finder', href: '/outreach/finder' },
  { name: 'Analytics', href: '/outreach/analytics' },
  { name: 'Settings', href: '/outreach/settings' },
];

/** In-workspace tab strip for /outreach/* (sidebar carries the section). */
export function OutreachTabs() {
  const pathname = usePathname();

  return (
    <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
      <div className="flex min-w-max items-center gap-1 border-b border-border">
        {tabs.map((tab) => {
          const active =
            tab.href === '/outreach'
              ? pathname === '/outreach'
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative px-3 py-2 text-[13px] font-medium transition-colors duration-150 ease-out',
                active
                  ? 'text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-[2px] after:rounded-full after:bg-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.name}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

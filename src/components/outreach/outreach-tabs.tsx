'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { name: 'Leads', href: '/outreach/leads' },
  { name: 'Campaigns', href: '/outreach/campaigns' },
  { name: 'Inbox', href: '/outreach/inbox' },
  { name: 'Finder', href: '/outreach/finder' },
  { name: 'Meetings', href: '/outreach/meetings' },
  { name: 'AI Personalizer', href: '/outreach/personalization' },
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
            pathname === tab.href ||
            pathname.startsWith(`${tab.href}/`) ||
            (tab.href === '/outreach/leads' && pathname === '/outreach');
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

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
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
  Sparkles,
  Plus,
  Timer,
  FileText,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useUIStore } from '@/stores/ui-store';
import { useAssistantStore } from '@/stores/assistant-store';

const navigationItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Clients', href: '/clients', icon: Users },
  { name: 'Projects', href: '/projects', icon: FolderKanban },
  { name: 'Tasks', href: '/tasks', icon: CheckSquare },
  { name: 'Calendar', href: '/calendar', icon: Calendar },
  { name: 'Time Tracker', href: '/time-tracker', icon: Clock },
  { name: 'Finance', href: '/finance', icon: DollarSign },
  { name: 'Knowledge Hub', href: '/knowledge', icon: BookOpen },
  { name: 'Analytics', href: '/analytics', icon: BarChart3 },
  { name: 'Settings', href: '/settings', icon: Settings },
];

const quickActions = [
  { name: 'New Project', href: '/projects', icon: Plus },
  { name: 'New Task', href: '/tasks', icon: CheckSquare },
  { name: 'Log Time', href: '/time-tracker', icon: Timer },
  { name: 'New Invoice', href: '/finance', icon: FileText },
];

export function CommandPalette() {
  const { commandPaletteOpen, closeCommandPalette } = useUIStore();
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const router = useRouter();

  // ⌘K opens the palette (previously bound to the AI assistant, which stays
  // reachable from the floating button and this palette's "Ask AI" entry).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (useUIStore.getState().commandPaletteOpen) closeCommandPalette();
        else useUIStore.getState().openCommandPalette();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeCommandPalette]);

  const navigate = (href: string) => {
    closeCommandPalette();
    router.push(href);
  };

  const run = (fn: () => void) => {
    closeCommandPalette();
    fn();
  };

  return (
    <CommandDialog open={commandPaletteOpen} onOpenChange={(o) => !o && closeCommandPalette()}>
      <CommandInput placeholder="Search pages, actions, or ask the AI assistant…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="AI Assistant">
          <CommandItem
            onSelect={() =>
              run(() =>
                openAssistant({ contextLabel: 'Command palette', seedQuestion: undefined })
              )
            }
          >
            <Sparkles className="mr-2 h-4 w-4 text-primary" />
            Ask the AI assistant about your business
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Quick Actions">
          {quickActions.map((item) => (
            <CommandItem key={item.name} onSelect={() => navigate(item.href)}>
              <item.icon className="mr-2 h-4 w-4" />
              {item.name}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Navigate">
          {navigationItems.map((item) => (
            <CommandItem key={item.href} onSelect={() => navigate(item.href)}>
              <item.icon className="mr-2 h-4 w-4" />
              {item.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

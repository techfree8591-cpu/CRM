'use client';

import { useMemo } from 'react';
import { ArrowUpDown, Pencil, Plus, ReceiptText, Search, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useExpensesList } from '@/hooks/use-finance';
import { useProjects } from '@/hooks/use-projects';
import { useFinanceStore } from '@/stores/finance-store';
import { useAuth } from '@/components/providers/auth-provider';
import { formatCurrencyPrecise } from '@/lib/format';
import {
  computeVisibleExpenses,
  expenseSortOptions,
  financePeriodLabel,
  type ExpenseSort,
  type FinancePeriod,
} from '@/components/finance/finance-utils';

interface ExpensesListProps {
  period?: FinancePeriod;
  sort?: ExpenseSort;
  onSortChange?: (sort: ExpenseSort) => void;
}

export function ExpensesList({
  period = 'all',
  sort = 'newest',
  onSortChange,
}: ExpensesListProps) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { searchParams, setSearchParams, openExpenseForm, openDeleteExpense } = useFinanceStore();
  const { data: projects = [] } = useProjects();
  const { data, isLoading, isError, error, refetch } = useExpensesList({
    project_id: searchParams.project_id || undefined,
  });

  const filtered = useMemo(
    () => computeVisibleExpenses(data || [], { query: searchParams.query, period, sort }),
    [data, searchParams.query, period, sort]
  );

  const total = filtered.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const hasActiveFilter = !!(searchParams.query || searchParams.project_id) || period !== 'all';

  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchParams.query || ''}
              onChange={(e) => setSearchParams({ query: e.target.value })}
              placeholder="Search expenses…"
              className="pl-8"
            />
          </div>
          <Select
            value={searchParams.project_id || 'all'}
            onValueChange={(v: string | null) =>
              setSearchParams({ project_id: v === 'all' ? '' : (v ?? '') })
            }
          >
            <SelectTrigger className="w-[160px]" aria-label="Filter by project">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={sort}
            onValueChange={(v: string | null) => v && onSortChange?.(v as ExpenseSort)}
          >
            <SelectTrigger className="w-[130px]" aria-label="Sort expenses">
              <ArrowUpDown className="size-3.5" />
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {expenseSortOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => openExpenseForm()}>
            <Plus className="mr-2 h-4 w-4" />
            Add Expense
          </Button>
        </div>

        {filtered.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {filtered.length} expense{filtered.length === 1 ? '' : 's'} · Total{' '}
            <span className="font-semibold tabular-nums">
              {formatCurrencyPrecise(total, currency)}
            </span>
            {period !== 'all' && (
              <span className="ml-1.5 text-xs text-muted-foreground/70">
                ({financePeriodLabel(period).toLowerCase()})
              </span>
            )}
          </p>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Failed to load expenses"
            message={error?.message || 'Could not load expenses.'}
            onRetry={() => refetch()}
            className="py-8"
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={ReceiptText}
            title={hasActiveFilter ? 'No matching expenses' : 'No expenses yet'}
            description="Track costs to see your real profit."
            action={{ label: 'Add Expense', onClick: () => openExpenseForm() }}
            className="py-8"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Project</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="text-muted-foreground">
                    {format(parseISO(expense.date), 'MMM d, yyyy')}
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    <span className="line-clamp-1">{expense.description}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{expense.category}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[140px] truncate text-muted-foreground">
                    {expense.project?.name || '—'}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrencyPrecise(Number(expense.amount), currency)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Edit"
                        onClick={() => openExpenseForm(expense)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Delete"
                        className="text-destructive hover:text-destructive"
                        onClick={() => openDeleteExpense(expense)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

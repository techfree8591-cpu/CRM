// ============================================================
// DATABASE TYPES
// Auto-generated TypeScript types matching the PostgreSQL schema
// ============================================================

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  company_name: string | null;
  job_title: string | null;
  phone: string | null;
  website: string | null;
  timezone: string;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  user_id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  notes: string | null;
  status: 'active' | 'inactive' | 'archived';
  color: string;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  user_id: string;
  client_id: string | null;
  name: string;
  description: string | null;
  status: 'not_started' | 'planning' | 'in_progress' | 'review' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  budget: number | null;
  hourly_rate: number | null;
  start_date: string | null;
  deadline: string | null;
  completed_at: string | null;
  progress: number;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  due_date: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  completed_at: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  project_id: string | null;
  milestone_id: string | null;
  title: string;
  description: string | null;
  status: 'todo' | 'in_progress' | 'review' | 'done' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date: string | null;
  labels: string[];
  is_recurring: boolean;
  recurring_interval: string | null;
  estimated_minutes: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
}

export interface TimeEntry {
  id: string;
  user_id: string;
  project_id: string | null;
  task_id: string | null;
  description: string | null;
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  is_billable: boolean;
  hourly_rate: number | null;
  created_at: string;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  project_id: string | null;
  task_id: string | null;
  milestone_id: string | null;
  title: string;
  description: string | null;
  event_type: 'meeting' | 'deadline' | 'deep_work' | 'reminder' | 'other';
  start_time: string;
  end_time: string | null;
  all_day: boolean;
  location: string | null;
  google_event_id: string | null;
  is_recurring: boolean;
  recurring_interval: 'daily' | 'weekly' | 'monthly' | null;
  recurring_end_date: string | null;
  recurring_base_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  client_id: string;
  project_id: string | null;
  invoice_number: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  issue_date: string;
  due_date: string;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  sort_order: number;
  created_at: string;
}

export interface Expense {
  id: string;
  user_id: string;
  project_id: string | null;
  description: string;
  amount: number;
  category: string;
  date: string;
  receipt_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface Note {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  title: string;
  content: string | null;
  note_type: 'general' | 'meeting' | 'research' | 'template' | 'sop';
  tags: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Contract {
  id: string;
  user_id: string;
  client_id: string;
  project_id: string | null;
  title: string;
  content: string | null;
  status: 'draft' | 'active' | 'completed' | 'terminated';
  start_date: string | null;
  end_date: string | null;
  value: number | null;
  file_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Document {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  folder: string;
  created_at: string;
}

export interface Activity {
  id: string;
  user_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  description: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ProjectComment {
  id: string;
  user_id: string;
  project_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectDependency {
  id: string;
  user_id: string;
  project_id: string;
  depends_on_project_id: string;
  created_at: string;
}

export interface ProjectDependencyWithProject extends ProjectDependency {
  depends_on_project?: Pick<Project, 'id' | 'name' | 'status'>;
  project?: Pick<Project, 'id' | 'name' | 'status'>;
}

export interface KnowledgeBase {
  id: string;
  user_id: string;
  title: string;
  content: string | null;
  category: string;
  tags: string[];
  embedding: number[] | null;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  id: string;
  user_id: string;
  theme: 'light' | 'dark' | 'system';
  sidebar_collapsed: boolean;
  default_currency: string;
  default_hourly_rate: number | null;
  notification_enabled: boolean;
  google_calendar_sync: boolean;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// ============================================================
// RELATIONSHIP TYPES (for joined queries)
// ============================================================

export interface ClientWithProjects extends Client {
  projects?: Project[];
  total_revenue?: number;
}

export interface ProjectWithClient extends Project {
  client?: Pick<Client, 'id' | 'name' | 'company' | 'email' | 'color' | 'status'>;
  milestones?: Milestone[];
  tasks?: Task[];
}

export interface TaskWithSubtasks extends Task {
  subtasks?: Subtask[];
  project?: Project;
}

// Task as shown in the task list / detail: flattened project + client info
// for display (no separate lookups needed).
export interface TaskListItem extends Task {
  project?: (Pick<Project, 'id' | 'name' | 'status'> & {
    client?: Pick<Client, 'id' | 'name' | 'color'> | null;
  }) | null;
  client?: Pick<Client, 'id' | 'name' | 'color'> | null; // flattened from project.client
}

export interface InvoiceWithItems extends Invoice {
  items?: InvoiceItem[];
  client?: Client;
}

/** Full invoice detail as shown in the finance sheet: list joins + items. */
export interface InvoiceDetail extends InvoiceListItem {
  items: InvoiceItem[];
}

export interface InvoiceListItem extends Invoice {
  client?: Pick<Client, 'id' | 'name' | 'company' | 'color' | 'status'> | null;
  project?: Pick<Project, 'id' | 'name' | 'status'> | null;
}

export interface ExpenseWithProject extends Expense {
  project?: Pick<Project, 'id' | 'name' | 'status'> | null;
}

export interface TimeEntryWithRelations extends TimeEntry {
  project?: Project;
  task?: Task;
}

export interface CalendarEventWithRelations extends CalendarEvent {
  project?: Pick<Project, 'id' | 'name' | 'status'> | null;
  task?: Pick<Task, 'id' | 'title' | 'status'> | null;
  milestone?: Pick<Milestone, 'id' | 'name' | 'status'> | null;
}

// Read-only deadline/due-date items overlaid from projects & tasks.
export interface CalendarDeadline {
  id: string;
  kind: 'project_deadline' | 'task_due';
  title: string;
  date: string; // yyyy-mm-dd
  source_id: string;
  project_id: string | null;
  status: string;
}

export interface NoteWithRelations extends Note {
  client?: Client;
  project?: Project;
}

// ============================================================
// API RESPONSE TYPES
// ============================================================

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
  page: number;
  per_page: number;
  total_pages: number;
}

// ============================================================
// DASHBOARD TYPES
// ============================================================

export interface DashboardStats {
  active_clients: number;
  active_projects: number;
  revenue_this_month: number;
  revenue_this_year: number;
  hours_today: number;
  hours_this_week: number;
  hours_this_month: number;
  outstanding_invoices: number;
  overdue_invoices: number;
  tasks_due_today: number;
  tasks_in_progress: number;
  total_revenue: number;
  total_expenses: number;
  profit: number;
}

export interface RevenueData {
  month: string;
  revenue: number;
  expenses: number;
  profit: number;
}

export interface ProductivityData {
  date: string;
  hours: number;
  tasks_completed: number;
}

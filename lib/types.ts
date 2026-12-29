export type Role = "worker" | "engineer" | "manager";
export type ActivityStatus = "pending" | "in_progress" | "delayed" | "completed";
export type SafetyStatus = "submitted" | "under_review" | "action_required" | "resolved";
export type SafetyType = "unsafe_condition" | "near_miss" | "accident" | "other";
export type Severity = "low" | "medium" | "high" | "critical";
export type SyncStatus = "saved" | "pending" | "synchronized";
export type AttendanceEvent = "check_in" | "check_out";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  employee_id: string | null;
  phone: string | null;
  status: "active" | "inactive";
  notify_safety: boolean;
  notify_activities: boolean;
  notify_attendance: boolean;
}
export interface Project {
  id: string;
  name: string;
  location: string | null;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: "planning" | "active" | "on_hold" | "completed";
  timezone: string;
  work_start: string;
}
export interface Activity {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  planned_start: string | null;
  planned_end: string | null;
  actual_start: string | null;
  actual_end: string | null;
  status: ActivityStatus;
  progress_pct: number;
  delay_reason: string | null;
  engineer_id: string | null;
  engineer_name: string | null;
  site_area: string | null;
  is_milestone: boolean;
}
export interface ProgressUpdate {
  id: string;
  progress_pct: number;
  status: ActivityStatus;
  note: string | null;
  delay_reason: string | null;
  photo_path: string | null;
  created_at: string;
  author_name: string | null;
}
export interface AttendanceRow {
  id: string;
  event_type: AttendanceEvent;
  event_time: string;
  sync_status: SyncStatus;
  source: "qr" | "correction";
  member_name: string | null;
  user_id: string;
}
export interface DailyRow {
  member_id: string;
  member_name: string;
  employee_id: string | null;
  member_role: Role;
  status: "present" | "late" | "absent";
  first_in: string | null;
  last_out: string | null;
  last_event: AttendanceEvent | null;
  last_sync: SyncStatus | null;
  events: number;
}
export interface Correction {
  id: string;
  subject_user_id: string;
  subject_name: string | null;
  requested_by_name: string | null;
  requested_event: AttendanceEvent;
  requested_time: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}
export interface SafetyReport {
  id: string;
  ref: string;
  reporter_id: string;
  reporter_name: string | null;
  type: SafetyType;
  description: string;
  location: string;
  occurred_at: string;
  severity: Severity;
  status: SafetyStatus;
  assigned_to: string | null;
  assignee_name: string | null;
  photo_path: string | null;
  created_at: string;
}
export interface SafetyAction {
  id: string;
  description: string;
  assignee_name: string | null;
  done_at: string | null;
  done_by_name: string | null;
  created_at: string;
}
export interface SafetyLog {
  id: string;
  actor_name: string | null;
  from_status: SafetyStatus | null;
  to_status: SafetyStatus;
  note: string | null;
  created_at: string;
}
export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  target_kind: string | null;
  target_id: string | null;
  is_read: boolean;
  created_at: string;
}
export interface Summary {
  progress: number;
  activities: { total: number; pending: number; in_progress: number; delayed: number; completed: number; overdue: number };
  attendance: { expected: number; present: number; late: number; absent: number; on_site: number };
  safety: { open: number; submitted: number; under_review: number; action_required: number; resolved: number; urgent_open: number };
  pending_corrections: number;
}

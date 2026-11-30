// Types that mirror the JSON of the Framora Spring Boot API (see Dtos.java).

export type Role = 'EDITOR' | 'ADMIN';
export type ActorType = 'EDITOR' | 'CLIENT';
export type ProjectStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'PAID' | 'DELIVERED';
export type VideoStatus = 'PROCESSING' | 'READY' | 'FAILED';
export type ChangeStatus = 'OPEN' | 'IN_PROGRESS' | 'AWAITING_CLIENT_CLARIFICATION' | 'RESOLVED';
export type DrawingTool = 'ARROW' | 'RECTANGLE' | 'FREEHAND';

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  AWAITING_CLIENT_CLARIFICATION: 'Awaiting clarification',
  RESOLVED: 'Resolved',
};
export const CHANGE_STATUSES: ChangeStatus[] = ['OPEN', 'IN_PROGRESS', 'AWAITING_CLIENT_CLARIFICATION', 'RESOLVED'];

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In Review',
  APPROVED: 'Approved',
  PAID: 'Paid',
  DELIVERED: 'Delivered',
};

export function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMoney(amount: number | null | undefined, currency = 'INR'): string {
  if (amount == null) return 'No fee';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export interface User { id: number; name: string; email: string; role: Role; enabled: boolean; createdAt: string; }
export interface AuthResponse { token: string; expiresAt: string; user: User; }
export interface Session { type: ActorType; user: User | null; projectId: number | null; projectTitle: string | null; displayName: string; }

export interface ReviewLink { token: string; url: string; expiresAt: string | null; revoked: boolean; active: boolean; }
export interface Version {
  id: number; versionNumber: number; originalFilename: string; sizeBytes: number; status: VideoStatus;
  failureReason: string | null; locked: boolean; approved: boolean; previewPath: string | null;
  thumbnailPath: string | null; createdAt: string;
}
export interface Project {
  id: number; title: string; clientName: string; deadline: string | null; includedRevisions: number;
  usedRevisions: number; agreedAmount: number | null; currency: string; paymentInstructions: string | null;
  status: ProjectStatus; createdAt: string; versionCount: number; latestVersion: Version | null;
  reviewLink: ReviewLink | null;
}
export interface CreateProject {
  title: string; clientName: string; deadline: string; includedRevisions?: number | null;
  agreedAmount?: number | null; currency?: string | null; paymentInstructions?: string | null;
}
export interface RevisionSummary {
  versionId: number; versionNumber: number; open: number; inProgress: number;
  awaitingClientClarification: number; resolved: number; total: number;
}

export interface Point { x: number; y: number; }
export interface Drawing {
  tool: DrawingTool;
  color: string;
  strokeWidth: number;
  points: Point[];
  strokes?: Point[][];
}
export interface ChangeRequestInfo { id: number; status: ChangeStatus; reopenedFromId: number | null; resolvedAt: string | null; }
export interface Comment {
  id: number; versionId: number; parentId: number | null; authorType: ActorType; authorName: string;
  text: string; timestampMs: number | null; timestampLabel: string | null; drawing: Drawing | null;
  audio: Attachment | null; changeRequest: ChangeRequestInfo | null; replies: Comment[]; createdAt: string;
}
export interface RevisionRequestResponse { openRequests: number; }
export interface ChangeRequest {
  id: number; commentId: number; versionId: number; timestampMs: number | null; timestampLabel: string | null;
  text: string; status: ChangeStatus; reopenedFromId: number | null; createdAt: string; resolvedAt: string | null;
}

export interface Attachment { name: string; size: number; contentType: string; }
export interface Message {
  id: number; mode: 'GENERAL' | 'TIMESTAMP'; commentId: number | null; senderType: ActorType; senderName: string;
  text: string | null; pinned: boolean; attachment: Attachment | null; createdAt: string;
}
export interface Page<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number; }

export interface Approval { id: number; versionId: number; versionNumber: number; approverName: string; approvedAt: string; openChangeRequests: number; }
export interface FinalStatus {
  approved: boolean; approvedVersionId: number | null; approvedVersionNumber: number | null;
  paymentRequired: boolean; paid: boolean; directSubmitted: boolean; directReference: string | null;
  canDownload: boolean; projectStatus: ProjectStatus; availableFormats: string[];
}
export interface Order { provider: string; orderId: string; amountMinor: number; currency: string; publicKey: string; }
export interface PaymentResult { orderId: string; status: string; paid: boolean; }

export interface PendingTask {
  changeRequestId: number; commentId: number; versionId: number; timestampMs: number | null;
  timestampLabel: string | null; text: string; status: ChangeStatus;
}
export interface Dashboard {
  projectId: number; title: string; clientName: string; status: ProjectStatus; nextDeadline: string | null;
  daysUntilDeadline: number | null; overdue: boolean; pendingChanges: number; openCount: number;
  inProgressCount: number; awaitingClarificationCount: number; unansweredClientComments: number;
  unansweredClientMessages: number; includedRevisions: number; usedRevisionRounds: number;
  remainingRevisionRounds: number; overRevisionLimit: boolean; latestVersionNumber: number | null;
  latestVersionStatus: VideoStatus | null; approved: boolean; paid: boolean; pendingTasks: PendingTask[];
}
export interface OverviewItem {
  projectId: number; title: string; clientName: string; deadline: string | null; daysUntilDeadline: number | null;
  status: ProjectStatus; pendingChanges: number; remainingRevisionRounds: number;
}
export interface Note { id: number; text: string; createdAt: string; updatedAt: string; }
export interface AppNotification {
  id: number; projectId: number; type: string; text: string; refId: number | null; seen: boolean; createdAt: string;
}
export interface MediaToken { token: string; expiresAt: string; }
export interface AdminStats { users: number; editors: number; projects: number; versions: number; storedBytes: number; approvals: number; }
export interface RealtimeEvent { type: string; payload: any; at: string; }

export function formatTime(ms: number | null | undefined): string {
  const totalSec = Math.max(0, Math.round((ms ?? 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor(totalSec / 60) % 60;
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

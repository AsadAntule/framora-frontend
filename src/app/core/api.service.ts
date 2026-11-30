import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AdminStats, AppNotification, Approval, ChangeRequest, ChangeStatus, Comment, CreateProject, Dashboard, Drawing,
  FinalStatus, MediaToken, Message, Note, Order, OverviewItem, Page, PaymentResult, Project, ReviewLink,
  RevisionRequestResponse, RevisionSummary, Session, User, Version,
} from './models';

/** One method per REST endpoint of the Spring Boot backend. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private p(id: number) { return `/api/projects/${id}`; }

  session() { return this.http.get<Session>('/api/auth/session'); }

  // projects
  projects() { return this.http.get<Project[]>('/api/projects'); }
  overview() { return this.http.get<OverviewItem[]>('/api/projects/overview'); }
  project(id: number) { return this.http.get<Project>(this.p(id)); }
  createProject(body: CreateProject) { return this.http.post<Project>('/api/projects', body); }
  updateProject(id: number, body: Partial<CreateProject>) { return this.http.patch<Project>(this.p(id), body); }
  deleteProject(id: number) { return this.http.delete<void>(this.p(id), { params: { confirm: true } }); }
  dashboard(id: number) { return this.http.get<Dashboard>(`${this.p(id)}/dashboard`); }
  mediaToken(id: number) { return this.http.get<MediaToken>(`${this.p(id)}/media-token`); }

  // review link
  createLink(id: number, expiresAt: string | null) { return this.http.post<ReviewLink>(`${this.p(id)}/review-link`, { expiresAt }); }
  updateLink(id: number, expiresAt: string | null) { return this.http.patch<ReviewLink>(`${this.p(id)}/review-link`, { expiresAt }); }
  revokeLink(id: number) { return this.http.delete<ReviewLink>(`${this.p(id)}/review-link`); }

  // versions
  versions(id: number) { return this.http.get<Version[]>(`${this.p(id)}/versions`); }
  summaries(id: number) { return this.http.get<RevisionSummary[]>(`${this.p(id)}/versions/summary`); }
  uploadVersion(id: number, file: File): Observable<HttpEvent<Version>> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<Version>(`${this.p(id)}/versions`, form, { reportProgress: true, observe: 'events' });
  }
  deleteVersion(id: number, versionId: number) { return this.http.delete<void>(`${this.p(id)}/versions/${versionId}`); }

  // comments and change requests
  comments(id: number, versionId: number) { return this.http.get<Comment[]>(`${this.p(id)}/versions/${versionId}/comments`); }
  addComment(id: number, versionId: number, text: string, timestampMs: number, drawing: Drawing | null) {
    return this.http.post<Comment>(`${this.p(id)}/versions/${versionId}/comments`, { text, timestampMs, drawing });
  }
  addCommentWithAudio(
    id: number,
    versionId: number,
    audio: File,
    timestampMs: number,
    text: string,
    drawing: Drawing | null,
  ) {
    const form = new FormData();
    form.append('audio', audio);
    form.append('timestampMs', String(timestampMs));
    if (text) form.append('text', text);
    if (drawing) form.append('drawingJson', JSON.stringify(drawing));
    return this.http.post<Comment>(`${this.p(id)}/versions/${versionId}/comments/audio`, form);
  }
  reply(id: number, commentId: number, text: string) {
    return this.http.post<Comment>(`${this.p(id)}/comments/${commentId}/replies`, { text });
  }
  replyWithAudio(id: number, commentId: number, audio: File, text: string) {
    const form = new FormData();
    form.append('audio', audio);
    if (text) form.append('text', text);
    return this.http.post<Comment>(`${this.p(id)}/comments/${commentId}/replies/audio`, form);
  }
  requestRevisions(id: number, versionId: number, note?: string) {
    return this.http.post<RevisionRequestResponse>(`${this.p(id)}/versions/${versionId}/request-revisions`, { note: note || null });
  }
  markChange(id: number, commentId: number) { return this.http.post<ChangeRequest>(`${this.p(id)}/comments/${commentId}/change-request`, {}); }
  setStatus(id: number, requestId: number, status: ChangeStatus) {
    return this.http.patch<ChangeRequest>(`${this.p(id)}/change-requests/${requestId}/status`, { status });
  }
  reopen(id: number, requestId: number, reason: string) {
    return this.http.post<ChangeRequest>(`${this.p(id)}/change-requests/${requestId}/reopen`, { reason });
  }

  // chat
  messages(id: number, page = 0, size = 50) {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<Message>>(`${this.p(id)}/messages`, { params });
  }
  postMessage(id: number, text: string) { return this.http.post<Message>(`${this.p(id)}/messages`, { text }); }
  postAttachment(id: number, file: File, text: string) {
    const form = new FormData();
    form.append('file', file);
    if (text) form.append('text', text);
    return this.http.post<Message>(`${this.p(id)}/messages/attachment`, form);
  }
  pin(id: number, messageId: number, pinned: boolean) { return this.http.patch<Message>(`${this.p(id)}/messages/${messageId}/pin`, { pinned }); }

  // approval, payment, delivery
  approve(id: number, versionId: number) { return this.http.post<Approval>(`${this.p(id)}/versions/${versionId}/approve`, { confirm: true }); }
  approvals(id: number) { return this.http.get<Approval[]>(`${this.p(id)}/approvals`); }
  finalStatus(id: number) { return this.http.get<FinalStatus>(`${this.p(id)}/final`); }
  createOrder(id: number) { return this.http.post<Order>(`${this.p(id)}/payments/order`, {}); }
  verifyPayment(id: number, orderId: string, paymentId: string, signature: string) {
    return this.http.post<PaymentResult>(`${this.p(id)}/payments/verify`, { orderId, paymentId, signature });
  }
  mockPay(id: number, orderId: string) { return this.http.post<PaymentResult>(`${this.p(id)}/payments/mock-pay`, { orderId }); }
  submitDirectPayment(id: number, reference: string) {
    return this.http.post<PaymentResult>(`${this.p(id)}/payments/direct`, { reference });
  }
  confirmDirectPayment(id: number) {
    return this.http.post<PaymentResult>(`${this.p(id)}/payments/confirm-direct`, {});
  }

  // notes (editor only)
  notes(id: number) { return this.http.get<Note[]>(`${this.p(id)}/notes`); }
  addNote(id: number, text: string) { return this.http.post<Note>(`${this.p(id)}/notes`, { text }); }
  updateNote(id: number, noteId: number, text: string) { return this.http.put<Note>(`${this.p(id)}/notes/${noteId}`, { text }); }
  deleteNote(id: number, noteId: number) { return this.http.delete<void>(`${this.p(id)}/notes/${noteId}`); }

  // notifications
  notifications(id: number) { return this.http.get<AppNotification[]>(`${this.p(id)}/notifications`, { params: { limit: 30 } }); }
  markSeen(id: number) { return this.http.post<{ updated: number }>(`${this.p(id)}/notifications/seen`, {}); }

  // admin
  adminUsers() { return this.http.get<User[]>('/api/admin/users'); }
  adminSetEnabled(userId: number, enabled: boolean) { return this.http.patch<User>(`/api/admin/users/${userId}/enabled`, { enabled }); }
  adminStats() { return this.http.get<AdminStats>('/api/admin/stats'); }
}

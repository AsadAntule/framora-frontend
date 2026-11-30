import { Injectable, inject } from '@angular/core';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { RealtimeService } from '../core/realtime.service';
import { parseApiError } from '../core/http';
import {
  AppNotification, Comment, Drawing, FinalStatus, Project, RealtimeEvent, RevisionSummary, Version,
} from '../core/models';

export type WorkspaceTab = 'comments' | 'chat' | 'versions' | 'share' | 'dashboard' | 'notes' | 'activity';

/**
 * State of one project page, shared by the player, comments, chat and panels (provided per workspace).
 * Everything the server pushes over WebSocket ends up here as a reload, so the screen always shows what
 * is saved on the server.
 */
@Injectable()
export class WorkspaceStore {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private realtime = inject(RealtimeService);

  projectId = 0;
  isEditor = false;
  ready = false;
  error = '';

  project: Project | null = null;
  versions: Version[] = [];
  currentVersionId: number | null = null;
  comments: Comment[] = [];
  summary: RevisionSummary | null = null;
  final: FinalStatus | null = null;
  unreadNotifications = 0;
  newVersionNotice: number | null = null;

  /** "?mediaToken=..." (editor) or "?reviewToken=..." (client): lets video and image tags authenticate. */
  mediaQuery = '';

  /** Live playhead of the player in seconds. */
  time = 0;
  /** Drawing the user made on a paused frame, sent together with the next comment. */
  pendingDrawing: Drawing | null = null;
  /** Exact timestamp in ms captured when the pending drawing was created. */
  pendingDrawingMs: number | null = null;
  /** Currently selected/displayed comment ID on the player. */
  activeCommentId: number | null = null;

  /** Active right-hand inspector tab. */
  activeTab: WorkspaceTab = 'comments';

  /** Every server event, for panels that keep their own data (chat, notes, dashboard). */
  events = new Subject<RealtimeEvent>();
  /** Panels ask the player to jump to a time in milliseconds and optionally display a drawing. */
  seek = new Subject<{ ms: number; drawing: Drawing | null; commentId?: number | null }>();
  /** The comment composer tells the player to forget the pending drawing after sending or removing. */
  drawingCleared = new Subject<void>();

  private sub?: Subscription;

  get currentVersion(): Version | null {
    return this.versions.find(v => v.id === this.currentVersionId) ?? null;
  }

  get remainingRevisions(): number {
    if (!this.project) return 0;
    return Math.max(0, this.project.includedRevisions - this.project.usedRevisions);
  }

  get revisionLimitReached(): boolean {
    if (!this.project) return false;
    return this.versions.length > 0 && this.project.usedRevisions >= this.project.includedRevisions;
  }

  mediaUrl(path: string | null | undefined): string | null {
    return path ? path + this.mediaQuery : null;
  }

  init(projectId: number, isEditor: boolean): void {
    this.destroy();
    this.projectId = projectId;
    this.isEditor = isEditor;
    this.ready = false;
    this.error = '';
    this.activeTab = 'comments';
    this.time = 0;
    this.pendingDrawing = null;
    this.pendingDrawingMs = null;
    this.activeCommentId = null;
    this.newVersionNotice = null;

    if (isEditor) {
      this.api.mediaToken(projectId).subscribe({
        next: t => { this.mediaQuery = '?mediaToken=' + encodeURIComponent(t.token); this.load(); },
        error: e => (this.error = parseApiError(e).message),
      });
    } else {
      this.mediaQuery = '?reviewToken=' + encodeURIComponent(this.auth.review ?? '');
      this.load();
    }
  }

  destroy(): void {
    this.sub?.unsubscribe();
    this.sub = undefined;
  }

  private load(): void {
    forkJoin({
      project: this.api.project(this.projectId),
      versions: this.api.versions(this.projectId),
      final: this.api.finalStatus(this.projectId),
      notifications: this.api.notifications(this.projectId).pipe(catchError(() => of([] as AppNotification[]))),
    }).subscribe({
      next: r => {
        this.project = r.project;
        this.versions = r.versions;
        this.final = r.final;
        this.unreadNotifications = r.notifications.filter(n => !n.seen).length;
        const ready = [...r.versions].reverse().find(v => v.status === 'READY');
        this.currentVersionId = (ready ?? r.versions[r.versions.length - 1])?.id ?? null;
        this.ready = true;
        this.loadComments();
        this.sub = this.realtime.watch(this.projectId, this.isEditor).subscribe(e => this.onEvent(e));
      },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  selectVersion(id: number): void {
    this.currentVersionId = id;
    this.time = 0;
    this.pendingDrawing = null;
    this.pendingDrawingMs = null;
    this.activeCommentId = null;
    this.newVersionNotice = null;
    this.drawingCleared.next();
    this.loadComments();
  }

  loadComments(): void {
    const id = this.currentVersionId;
    if (id == null) { this.comments = []; this.summary = null; return; }
    forkJoin({
      comments: this.api.comments(this.projectId, id),
      summaries: this.api.summaries(this.projectId).pipe(catchError(() => of([] as RevisionSummary[]))),
    }).subscribe({
      next: r => {
        if (this.currentVersionId !== id) return;
        this.comments = r.comments;
        this.summary = r.summaries.find(s => s.versionId === id) ?? null;
      },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  reloadProject(autoSwitchNewReady = false): void {
    const prevLatestReadyId = [...this.versions].reverse().find(v => v.status === 'READY')?.id ?? null;
    forkJoin({
      project: this.api.project(this.projectId),
      versions: this.api.versions(this.projectId),
      final: this.api.finalStatus(this.projectId),
      notifications: this.api.notifications(this.projectId).pipe(catchError(() => of([] as AppNotification[]))),
    }).subscribe({
      next: r => {
        this.project = r.project;
        this.versions = r.versions;
        this.final = r.final;
        this.unreadNotifications = r.notifications.filter(n => !n.seen).length;

        const newestReady = [...r.versions].reverse().find(v => v.status === 'READY') ?? null;
        const hasNewReady = newestReady && newestReady.id !== prevLatestReadyId && newestReady.id !== this.currentVersionId;

        if (this.currentVersionId == null || !r.versions.some(v => v.id === this.currentVersionId)) {
          this.currentVersionId = (newestReady ?? r.versions[r.versions.length - 1])?.id ?? null;
          this.loadComments();
        } else if (autoSwitchNewReady && hasNewReady && newestReady) {
          if (!this.isEditor && !this.pendingDrawing) {
            this.selectVersion(newestReady.id);
            this.newVersionNotice = newestReady.versionNumber;
          } else {
            this.newVersionNotice = newestReady.versionNumber;
          }
        }
      },
      error: () => {},
    });
  }

  private onEvent(e: RealtimeEvent): void {
    switch (e.type) {
      case 'comment.created':
      case 'comment.reply':
      case 'changeRequest.created':
      case 'changeRequest.updated':
        this.loadComments();
        break;
      case 'revisions.requested':
        this.loadComments();
        this.reloadProject(false);
        break;
      case 'version.updated':
        this.reloadProject(true);
        break;
      case 'version.approved':
      case 'payment.submitted':
      case 'payment.verified':
      case 'project.delivered':
        this.reloadProject(false);
        break;
    }
    this.events.next(e);
  }
}

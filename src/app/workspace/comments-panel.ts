import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { parseApiError } from '../core/http';
import { CHANGE_STATUSES, CHANGE_STATUS_LABEL, ChangeStatus, Comment, formatTime } from '../core/models';
import { AudioPlayerComponent } from './audio-player';
import { AudioRecorderComponent } from './audio-recorder';
import { WorkspaceStore } from './store';

type CommentFilter = 'all' | 'changes' | 'open' | 'drawings';

@Component({
  selector: 'app-comments',
  imports: [FormsModule, AudioRecorderComponent, AudioPlayerComponent],
  template: `
    <div class="panel-body">
      @if (store.currentVersion?.status === 'READY' && !store.final?.paid && store.final?.projectStatus !== 'DELIVERED') {
        @if (!store.isEditor || editorNoteOpen) {
          <form class="composer" (ngSubmit)="send()">
            <div class="row-between">
              <button type="button" class="pill brand mono" style="cursor: pointer;" (click)="jumpToPendingFrame()"
                      [title]="store.pendingDrawing ? 'Jump to annotated frame' : 'Current time'">
                &#64; {{ targetTimeLabel() }}
              </button>

              @if (!store.isEditor) {
                @if (store.pendingDrawing) {
                  <span class="pill warn">
                    Sketch attached
                    <button type="button" class="link-btn" (click)="dropDrawing()">Remove</button>
                  </span>
                } @else {
                  <span class="muted small-text">Click "Annotate frame" to draw on video</span>
                }
              } @else {
                <button type="button" class="link-btn" (click)="editorNoteOpen = false">Close</button>
              }
            </div>

            <textarea name="text" [(ngModel)]="text" rows="2" maxlength="4000"
                      [placeholder]="store.isEditor ? 'Add a timestamped note or voice clip...' : (store.pendingDrawing ? 'Describe the edit for your sketch...' : 'Write a note or record voice feedback...')"
                      [class.invalid]="!!fieldErrors['text']"
                      (input)="fieldErrors = {}"></textarea>
            @if (fieldErrors['text']) { <span class="field-err">{{ fieldErrors['text'] }}</span> }

            <app-audio-recorder [(audio)]="pendingAudio" [disabled]="busy" label="Record voice" />

            <div class="row-between">
              @if (!store.isEditor) {
                <label class="inline-check small-text text-2">
                  <input type="checkbox" name="asChange" [(ngModel)]="markAsChange" />
                  <span>Track as edit request</span>
                </label>
              } @else {
                <span></span>
              }

              <button class="btn primary sm" type="submit" [disabled]="busy || (!text.trim() && !pendingAudio)">
                {{ busy ? 'Sending...' : (store.isEditor ? 'Post note' : 'Add comment') }}
              </button>
            </div>
            @if (error && !fieldErrors['text']) { <span class="field-err">{{ error }}</span> }
          </form>
        } @else {
          <div class="row-between" style="margin-bottom: 0.7rem;">
            <span class="muted small-text">Click any timestamp to jump to that scene.</span>
            <button type="button" class="btn xs" (click)="editorNoteOpen = true">+ Editor note</button>
          </div>
        }
      }

      @if (store.comments.length > 0) {
        <div class="row" style="margin-bottom: 0.7rem;">
          <button type="button" class="chip-filter" [class.on]="filter === 'all'" (click)="filter = 'all'">
            All ({{ store.comments.length }})
          </button>
          <button type="button" class="chip-filter" [class.on]="filter === 'open'" (click)="filter = 'open'">
            Open ({{ (store.summary?.open ?? 0) + (store.summary?.inProgress ?? 0) }})
          </button>
          <button type="button" class="chip-filter" [class.on]="filter === 'changes'" (click)="filter = 'changes'">
            Requests
          </button>
          <button type="button" class="chip-filter" [class.on]="filter === 'drawings'" (click)="filter = 'drawings'">
            Sketches
          </button>
        </div>
      }

      @if (error && store.currentVersion?.status !== 'READY') {
        <div class="alert err" style="margin-bottom: 0.6rem;">{{ error }}</div>
      }

      @if (store.comments.length === 0) {
        <p class="muted small-text">No comments on this cut yet.</p>
      } @else if (filtered().length === 0) {
        <p class="muted small-text">No comments match this filter.</p>
      }

      @for (c of filtered(); track c.id) {
        <article class="comment"
                 [class.resolved]="c.changeRequest?.status === 'RESOLVED'"
                 [class.active-frame]="c.id === store.activeCommentId">
          <div class="row-between">
            <div class="row" style="gap: 0.45rem;">
              <button type="button" class="pill brand mono" style="cursor: pointer;" (click)="jump(c)" title="Jump to scene">
                {{ formatTs(c.timestampMs, c.timestampLabel) }}
              </button>
              <b class="small-text">{{ c.authorName }}</b>
              @if (c.drawing) {
                <button type="button" class="pill warn" style="cursor: pointer;" (click)="jump(c)" title="Show sketch">
                  Sketch
                </button>
              }
            </div>
            @if (c.changeRequest; as cr) {
              <span class="pill" [class]="statusPillClass(cr.status)">{{ statusLabel(cr.status) }}</span>
            }
          </div>

          @if (c.text && (!c.audio || c.text !== 'Voice note')) {
            <p class="comment-text">{{ c.text }}</p>
          }
          @if (c.audio) {
            <app-audio-player style="display: block; margin-top: 0.45rem;" [src]="audioUrl(c)" />
          }

          @if (c.changeRequest; as cr) {
            @if (cr.reopenedFromId || (store.isEditor && cr.status !== 'RESOLVED') || (!store.isEditor && cr.status === 'RESOLVED' && reopeningId !== cr.id)) {
              <div class="row" style="margin-top: 0.45rem;">
                @if (cr.reopenedFromId) { <span class="muted small-text">Reopened</span> }
                @if (store.isEditor && cr.status !== 'RESOLVED') {
                  <select style="width: auto; padding: 0.25rem 0.5rem; font-size: 0.8rem;"
                          [ngModel]="cr.status" (ngModelChange)="setStatus(cr.id, $event)" aria-label="Change status">
                    @for (s of statuses; track s) { <option [value]="s">{{ statusLabel(s) }}</option> }
                  </select>
                }
                @if (!store.isEditor && cr.status === 'RESOLVED' && reopeningId !== cr.id) {
                  <button type="button" class="btn xs" (click)="startReopen(cr.id)">Reopen</button>
                }
              </div>
            }

            @if (reopeningId === cr.id) {
              <form class="stack-sm" style="margin-top: 0.5rem;" (ngSubmit)="submitReopen(cr.id)">
                <input name="reopenReason" [(ngModel)]="reopenReason" maxlength="1000"
                       placeholder="Explain what still needs adjusting..."
                       [class.invalid]="!!reopenError" />
                @if (reopenError) { <span class="field-err">{{ reopenError }}</span> }
                <div class="row">
                  <button class="btn xs primary" type="submit" [disabled]="!reopenReason.trim()">Confirm reopen</button>
                  <button class="btn xs ghost" type="button" (click)="reopeningId = null">Cancel</button>
                </div>
              </form>
            }
          } @else if (!store.isEditor && !c.parentId && !store.final?.paid && store.final?.projectStatus !== 'DELIVERED') {
            <button type="button" class="btn xs" style="margin-top: 0.25rem;" (click)="markChange(c)">
              Mark as change request
            </button>
          }

          @for (r of c.replies; track r.id) {
            <div class="reply">
              <div class="row">
                <b class="small-text">{{ r.authorName }}</b>
                <span class="pill" [class.warn]="r.authorType === 'CLIENT'" [class.subtle]="r.authorType !== 'CLIENT'">
                  {{ r.authorType === 'CLIENT' ? 'Client' : 'Editor' }}
                </span>
              </div>
              @if (r.text && (!r.audio || r.text !== 'Voice reply')) {
                <p class="comment-text">{{ r.text }}</p>
              }
              @if (r.audio) {
                <app-audio-player style="display: block; margin-top: 0.35rem;" [src]="audioUrl(r)" />
              }
            </div>
          }

          @if (replyingTo === c.id) {
            <form class="stack-sm" style="margin-top: 0.55rem;" (ngSubmit)="sendReply(c)">
              <input name="reply" [(ngModel)]="replyText" placeholder="Write a reply or record a voice note..." maxlength="4000" />
              <app-audio-recorder [(audio)]="replyAudio" [disabled]="replyBusy" label="Voice reply" />
              <div class="row">
                <button class="btn xs primary" type="submit" [disabled]="replyBusy || (!replyText.trim() && !replyAudio)">
                  {{ replyBusy ? 'Sending...' : 'Reply' }}
                </button>
                <button class="btn xs ghost" type="button" (click)="cancelReply()">Cancel</button>
              </div>
            </form>
          } @else {
            <div style="margin-top: 0.4rem;">
              <button type="button" class="link-btn" (click)="startReply(c.id)">Reply</button>
            </div>
          }
        </article>
      }
    </div>
  `,
})
export class CommentsPanelComponent {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);

  statuses = CHANGE_STATUSES;
  filter: CommentFilter = 'all';

  text = '';
  pendingAudio: File | null = null;
  markAsChange = true;
  editorNoteOpen = false;
  busy = false;
  error = '';
  fieldErrors: Record<string, string> = {};

  replyingTo: number | null = null;
  replyText = '';
  replyAudio: File | null = null;
  replyBusy = false;

  reopeningId: number | null = null;
  reopenReason = '';
  reopenError = '';

  statusLabel(s: ChangeStatus): string { return CHANGE_STATUS_LABEL[s]; }

  statusPillClass(s: ChangeStatus): string {
    if (s === 'RESOLVED') return 'pill ok';
    if (s === 'OPEN') return 'pill err';
    if (s === 'IN_PROGRESS') return 'pill warn';
    return 'pill brand';
  }

  audioUrl(c: Comment): string {
    return `/api/projects/${this.store.projectId}/comments/${c.id}/audio` + this.store.mediaQuery;
  }

  targetTimeMs(): number {
    if (this.store.pendingDrawing && this.store.pendingDrawingMs !== null) {
      return this.store.pendingDrawingMs;
    }
    const safeSec = Number.isFinite(this.store.time) ? Math.max(0, this.store.time) : 0;
    return Math.round(safeSec * 1000);
  }

  targetTimeLabel(): string {
    return formatTime(this.targetTimeMs());
  }

  formatTs(ms: number | null | undefined, fallback: string | null | undefined): string {
    if (ms !== null && ms !== undefined) return formatTime(ms);
    return fallback ?? '0:00';
  }

  filtered(): Comment[] {
    if (this.filter === 'all') return this.store.comments;
    if (this.filter === 'changes') return this.store.comments.filter(c => !!c.changeRequest);
    if (this.filter === 'open') return this.store.comments.filter(c => c.changeRequest && c.changeRequest.status !== 'RESOLVED');
    return this.store.comments.filter(c => !!c.drawing);
  }

  jump(c: Comment): void {
    this.store.seek.next({ ms: c.timestampMs ?? 0, drawing: c.drawing, commentId: c.id });
  }

  jumpToPendingFrame(): void {
    if (this.store.pendingDrawing && this.store.pendingDrawingMs !== null) {
      this.store.seek.next({
        ms: this.store.pendingDrawingMs,
        drawing: this.store.pendingDrawing,
        commentId: null,
      });
    }
  }

  dropDrawing(): void {
    this.store.pendingDrawing = null;
    this.store.pendingDrawingMs = null;
    this.store.drawingCleared.next();
  }

  send(): void {
    const versionId = this.store.currentVersionId;
    const clean = this.text.trim();
    if (versionId == null) return;
    if (!clean && !this.pendingAudio) {
      this.fieldErrors = { text: 'Write a comment or record a voice note.' };
      return;
    }
    this.busy = true;
    this.error = '';
    this.fieldErrors = {};
    const ms = this.targetTimeMs();
    const drawing = this.store.pendingDrawing;

    const call = this.pendingAudio
      ? this.api.addCommentWithAudio(this.store.projectId, versionId, this.pendingAudio, ms, clean, drawing)
      : this.api.addComment(this.store.projectId, versionId, clean, ms, drawing);

    call.subscribe({
      next: created => {
        const finish = () => {
          this.text = '';
          this.pendingAudio = null;
          this.busy = false;
          this.store.pendingDrawing = null;
          this.store.pendingDrawingMs = null;
          this.store.drawingCleared.next();
          this.store.loadComments();
          if (created.drawing) {
            this.store.seek.next({ ms: created.timestampMs ?? ms, drawing: created.drawing, commentId: created.id });
          }
        };
        if (!this.store.isEditor && this.markAsChange) {
          this.api.markChange(this.store.projectId, created.id).subscribe({
            next: () => { finish(); this.store.reloadProject(); },
            error: () => finish(),
          });
        } else {
          finish();
        }
      },
      error: e => {
        this.busy = false;
        const parsed = parseApiError(e);
        this.error = parsed.message;
        this.fieldErrors = parsed.fieldErrors;
      },
    });
  }

  startReply(commentId: number): void {
    this.replyingTo = commentId;
    this.replyText = '';
    this.replyAudio = null;
  }

  cancelReply(): void {
    this.replyingTo = null;
    this.replyText = '';
    this.replyAudio = null;
  }

  sendReply(c: Comment): void {
    const clean = this.replyText.trim();
    if (!clean && !this.replyAudio) return;
    this.replyBusy = true;
    const call = this.replyAudio
      ? this.api.replyWithAudio(this.store.projectId, c.id, this.replyAudio, clean)
      : this.api.reply(this.store.projectId, c.id, clean);
    call.subscribe({
      next: () => {
        this.replyBusy = false;
        this.cancelReply();
        this.store.loadComments();
      },
      error: e => {
        this.replyBusy = false;
        this.error = parseApiError(e).message;
      },
    });
  }

  markChange(c: Comment): void {
    this.api.markChange(this.store.projectId, c.id).subscribe({
      next: () => { this.store.loadComments(); this.store.reloadProject(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  setStatus(requestId: number, status: ChangeStatus): void {
    this.api.setStatus(this.store.projectId, requestId, status).subscribe({
      next: () => { this.store.loadComments(); this.store.reloadProject(); },
      error: e => { this.error = parseApiError(e).message; this.store.loadComments(); },
    });
  }

  startReopen(requestId: number): void {
    this.reopeningId = requestId;
    this.reopenReason = '';
    this.reopenError = '';
  }

  submitReopen(requestId: number): void {
    const clean = this.reopenReason.trim();
    if (!clean) {
      this.reopenError = 'Describe what still needs to change.';
      return;
    }
    this.api.reopen(this.store.projectId, requestId, clean).subscribe({
      next: () => {
        this.reopeningId = null;
        this.reopenReason = '';
        this.reopenError = '';
        this.store.loadComments();
        this.store.reloadProject();
      },
      error: e => (this.reopenError = parseApiError(e).message),
    });
  }
}

import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { parseApiError } from '../core/http';
import {
  AppNotification, Approval, CHANGE_STATUS_LABEL, Dashboard, Note, PendingTask, Version, formatBytes, formatMoney,
} from '../core/models';
import { WorkspaceStore } from './store';

// ---------------------------------------------------------------------------------------------- versions

@Component({
  selector: 'app-versions',
  imports: [DatePipe],
  template: `
    <div class="panel-body stack">
      @if (store.project; as p) {
        <div class="row-between small-text">
          <span class="text-2">Revision rounds used</span>
          <span class="pill" [class.warn]="store.revisionLimitReached" [class.subtle]="!store.revisionLimitReached">
            {{ p.usedRevisions }} of {{ p.includedRevisions }} used
          </span>
        </div>
      }

      @if (!store.final?.paid && store.final?.projectStatus !== 'DELIVERED') {
        @if (store.revisionLimitReached) {
          <div class="alert warn">
            All {{ store.project?.includedRevisions }} included revision rounds have been uploaded.
            Client can review this cut and approve it for delivery.
          </div>
        } @else {
          <label class="card stack-sm" style="cursor: pointer; border-style: dashed;">
            <input type="file" accept=".mp4,.mov,.m4v,.webm,.mkv,.avi,video/*" (change)="pick($event)" [disabled]="uploading" />
            <div class="row-between">
              <b>{{ store.versions.length ? 'Upload V' + (store.versions.length + 1) + ' (revision ' + ((store.project?.usedRevisions ?? 0) + 1) + ')' : 'Upload V1 (initial cut)' }}</b>
              <span class="btn sm primary">Choose file</span>
            </div>
            <span class="muted small-text">MP4, MOV, WebM, MKV up to 2 GB. Previous cuts stay preserved.</span>
          </label>
        }
      }

      @if (uploading) {
        <div class="stack-sm">
          <div class="progress"><div [style.width.%]="progress"></div></div>
          <span class="muted small-text">Uploading... {{ progress }}%</span>
        </div>
      }
      @if (error) { <div class="alert err">{{ error }}</div> }

      @if (store.versions.length === 0) {
        <p class="muted small-text">No video versions uploaded yet.</p>
      }

      @for (v of reversed(); track v.id) {
        <div class="card stack-sm" [style.border-color]="v.id === store.currentVersionId ? 'var(--brand)' : ''">
          <div class="row-between">
            <div class="row">
              <b>Version {{ v.versionNumber }}</b>
              <span class="pill" [class]="versionPill(v)">{{ v.status.toLowerCase() }}</span>
              @if (v.approved) { <span class="pill ok">Approved</span> }
              @if (v.locked) { <span class="pill subtle">Locked</span> }
            </div>
            @if (v.id === store.currentVersionId) {
              <span class="pill brand">Viewing</span>
            }
          </div>

          <div class="muted small-text">
            {{ v.originalFilename }} &middot; {{ size(v.sizeBytes) }} &middot; {{ v.createdAt | date: 'd MMM y, HH:mm' }}
          </div>

          @if (v.status === 'FAILED') {
            <div class="alert err">{{ v.failureReason || 'Processing failed.' }}</div>
          }

          <div class="row">
            <button type="button" class="btn xs" (click)="store.selectVersion(v.id)" [disabled]="v.id === store.currentVersionId">
              Open in player
            </button>
            <a class="btn xs" [href]="originalUrl(v)">Download original</a>
            @if (v.status === 'FAILED' && confirmRemoveId !== v.id) {
              <button type="button" class="btn xs danger" (click)="confirmRemoveId = v.id">Remove</button>
            }
          </div>

          @if (confirmRemoveId === v.id) {
            <div class="row">
              <span class="small-text text-2">Remove failed version {{ v.versionNumber }}?</span>
              <button type="button" class="btn xs danger" (click)="remove(v)">Confirm</button>
              <button type="button" class="btn xs ghost" (click)="confirmRemoveId = null">Cancel</button>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class VersionsPanelComponent {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);

  uploading = false;
  progress = 0;
  error = '';
  confirmRemoveId: number | null = null;

  reversed(): Version[] { return [...this.store.versions].reverse(); }
  size(n: number): string { return formatBytes(n); }
  originalUrl(v: Version): string {
    return `/api/projects/${this.store.projectId}/versions/${v.id}/original` + this.store.mediaQuery;
  }

  versionPill(v: Version): string {
    if (v.status === 'READY') return 'pill ok';
    if (v.status === 'PROCESSING') return 'pill warn';
    return 'pill err';
  }

  pick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024 * 1024) { this.error = 'The video is larger than 2 GB.'; return; }
    this.uploading = true;
    this.progress = 0;
    this.error = '';
    this.api.uploadVersion(this.store.projectId, file).subscribe({
      next: ev2 => {
        if (ev2.type === HttpEventType.UploadProgress && ev2.total) this.progress = Math.round((100 * ev2.loaded) / ev2.total);
        if (ev2.type === HttpEventType.Response) {
          this.uploading = false;
          const created = ev2.body as Version;
          this.store.reloadProject();
          if (created) this.store.selectVersion(created.id);
        }
      },
      error: e => { this.uploading = false; this.error = parseApiError(e).message; },
    });
  }

  remove(v: Version): void {
    this.api.deleteVersion(this.store.projectId, v.id).subscribe({
      next: () => { this.confirmRemoveId = null; this.store.reloadProject(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }
}

// ---------------------------------------------------------------------------------------------- share

@Component({
  selector: 'app-share',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="panel-body stack">
      @if (link; as l) {
        <div class="row-between">
          <b>Client review link</b>
          <span class="pill" [class.ok]="l.active" [class.err]="l.revoked" [class.warn]="!l.active && !l.revoked">
            {{ l.revoked ? 'Revoked' : l.active ? 'Active' : 'Expired' }}
          </span>
        </div>

        <p class="muted small-text">Clients open this link directly without creating an account.</p>

        <div class="row">
          <input class="grow mono small-text" readonly [value]="l.url" (focus)="$any($event.target).select()" />
          <button type="button" class="btn sm primary" (click)="copy(l.url)">{{ copied ? 'Copied' : 'Copy' }}</button>
        </div>

        @if (l.expiresAt) {
          <p class="muted small-text">Current expiry: {{ l.expiresAt | date: 'd MMM y, HH:mm' }}</p>
        } @else {
          <p class="muted small-text">No expiration date set.</p>
        }

        <div class="field">
          <label class="field-label" for="share-exp">
            <span>Set or update expiry</span>
            <span class="field-hint">Optional</span>
          </label>
          <input id="share-exp" type="datetime-local" [(ngModel)]="expiry" name="expiry"
                 [class.invalid]="!!expiryError" (input)="expiryError = ''" />
          @if (expiryError) { <span class="field-err">{{ expiryError }}</span> }
        </div>

        <div class="row">
          <button type="button" class="btn sm" (click)="saveExpiry()">Save expiry</button>
          <button type="button" class="btn sm" (click)="create()">Generate new link</button>
          @if (!l.revoked && !confirmingRevoke) {
            <button type="button" class="btn sm danger" (click)="confirmingRevoke = true">Revoke</button>
          }
        </div>

        @if (confirmingRevoke) {
          <div class="alert warn stack-sm">
            <span>Revoke this link immediately? Your client will lose access until you generate a new one.</span>
            <div class="row">
              <button type="button" class="btn xs danger" (click)="revoke()">Confirm revoke</button>
              <button type="button" class="btn xs ghost" (click)="confirmingRevoke = false">Cancel</button>
            </div>
          </div>
        }

        <p class="muted small-text">Generating a new link invalidates the previous URL immediately.</p>
      } @else {
        <div class="stack-sm">
          <b>Share project for review</b>
          <p class="muted small-text">Create a private link so your client can watch cuts, annotate frames, and approve.</p>
        </div>

        <div class="field">
          <label class="field-label" for="share-exp-new">
            <span>Link expiry</span>
            <span class="field-hint">Optional</span>
          </label>
          <input id="share-exp-new" type="datetime-local" [(ngModel)]="expiry" name="expiry"
                 [class.invalid]="!!expiryError" (input)="expiryError = ''" />
          @if (expiryError) { <span class="field-err">{{ expiryError }}</span> }
        </div>

        <div>
          <button type="button" class="btn primary" (click)="create()">Create review link</button>
        </div>
      }

      @if (error) { <div class="alert err">{{ error }}</div> }
    </div>
  `,
})
export class SharePanelComponent implements OnInit {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);

  expiry = '';
  copied = false;
  error = '';
  expiryError = '';
  confirmingRevoke = false;

  get link() { return this.store.project?.reviewLink ?? null; }

  ngOnInit(): void {
    const exp = this.link?.expiresAt;
    if (exp) {
      const d = new Date(exp);
      if (!Number.isNaN(d.getTime())) {
        const pad = (n: number) => String(n).padStart(2, '0');
        this.expiry = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
    }
  }

  private validatedExpiryIso(): string | null | undefined {
    if (!this.expiry) return null;
    const d = new Date(this.expiry);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
      this.expiryError = 'Expiry must be a future date and time.';
      return undefined;
    }
    return d.toISOString();
  }

  create(): void {
    this.error = '';
    this.expiryError = '';
    const iso = this.validatedExpiryIso();
    if (iso === undefined) return;
    this.api.createLink(this.store.projectId, iso).subscribe({
      next: () => { this.confirmingRevoke = false; this.store.reloadProject(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  saveExpiry(): void {
    this.error = '';
    this.expiryError = '';
    const iso = this.validatedExpiryIso();
    if (iso === undefined) return;
    this.api.updateLink(this.store.projectId, iso).subscribe({
      next: () => this.store.reloadProject(),
      error: e => (this.error = parseApiError(e).message),
    });
  }

  revoke(): void {
    this.api.revokeLink(this.store.projectId).subscribe({
      next: () => { this.confirmingRevoke = false; this.store.reloadProject(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  copy(url: string): void {
    navigator.clipboard?.writeText(url).then(() => {
      this.copied = true;
      setTimeout(() => (this.copied = false), 1600);
    });
  }
}

// ---------------------------------------------------------------------------------------------- dashboard (overview)

@Component({
  selector: 'app-dashboard',
  template: `
    <div class="panel-body stack">
      @if (d; as x) {
        <div class="grid2">
          <div class="stat-tile">
            <span class="stat-val">{{ x.pendingChanges }}</span>
            <span class="stat-lbl">Pending changes</span>
          </div>
          <div class="stat-tile">
            <span class="stat-val">{{ x.unansweredClientComments + x.unansweredClientMessages }}</span>
            <span class="stat-lbl">Unanswered client items</span>
          </div>
          <div class="stat-tile" [class.warn]="x.overdue">
            <span class="stat-val">{{ x.daysUntilDeadline === null ? '—' : x.daysUntilDeadline + 'd' }}</span>
            <span class="stat-lbl">{{ x.overdue ? 'Overdue' : 'To deadline' }}</span>
          </div>
          <div class="stat-tile" [class.warn]="x.overRevisionLimit">
            <span class="stat-val">{{ x.remainingRevisionRounds }} / {{ x.includedRevisions }}</span>
            <span class="stat-lbl">Revision rounds left</span>
          </div>
        </div>

        @if (x.overRevisionLimit) {
          <div class="alert warn">Included revision rounds have been exceeded ({{ x.usedRevisionRounds }} used).</div>
        }

        <div class="row small-text text-2">
          <span>Open: <b>{{ x.openCount }}</b></span>
          <span>&middot;</span>
          <span>In progress: <b>{{ x.inProgressCount }}</b></span>
          <span>&middot;</span>
          <span>Clarifying: <b>{{ x.awaitingClarificationCount }}</b></span>
        </div>

        <div class="stack-sm">
          <h4>Pending tasks</h4>
          @if (x.pendingTasks.length === 0) {
            <p class="muted small-text">All change requests are resolved.</p>
          }
          @for (t of x.pendingTasks; track t.changeRequestId) {
            <div class="list-item" style="cursor: pointer;" (click)="jumpToTask(t)">
              <div class="row-between">
                <span class="pill brand mono">{{ t.timestampLabel || '00:00.000' }}</span>
                <span class="pill" [class]="t.status === 'OPEN' ? 'pill err' : t.status === 'IN_PROGRESS' ? 'pill warn' : 'pill brand'">
                  {{ label(t.status) }}
                </span>
              </div>
              <span class="small-text">{{ t.text }}</span>
            </div>
          }
        </div>
      } @else {
        <p class="muted small-text">Loading overview...</p>
      }
    </div>
  `,
})
export class DashboardPanelComponent implements OnInit, OnDestroy {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);
  d: Dashboard | null = null;
  private sub?: Subscription;

  ngOnInit(): void {
    this.load();
    this.sub = this.store.events.subscribe(() => this.load());
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  label(s: PendingTask['status']): string { return CHANGE_STATUS_LABEL[s]; }

  jumpToTask(t: PendingTask): void {
    if (t.versionId && this.store.currentVersionId !== t.versionId) {
      this.store.selectVersion(t.versionId);
    }
    this.store.activeTab = 'comments';
    if (t.timestampMs != null) {
      setTimeout(() => this.store.seek.next({ ms: t.timestampMs!, drawing: null }), 80);
    }
  }

  load(): void {
    this.api.dashboard(this.store.projectId).subscribe({ next: d => (this.d = d), error: () => {} });
  }
}

// ---------------------------------------------------------------------------------------------- notes

@Component({
  selector: 'app-notes',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="panel-body stack">
      <p class="muted small-text">Private scratchpad — clients never see these notes.</p>

      <form class="stack-sm" (ngSubmit)="add()">
        <textarea name="n" [(ngModel)]="text" rows="2" maxlength="4000" placeholder="Add a private production note..."></textarea>
        <div class="row-between">
          <span></span>
          <button class="btn primary sm" type="submit" [disabled]="!text.trim()">Save note</button>
        </div>
      </form>

      @if (error) { <div class="alert err">{{ error }}</div> }

      <div>
        @for (n of notes; track n.id) {
          <div class="list-item">
            @if (editing === n.id) {
              <textarea [(ngModel)]="editText" name="e{{ n.id }}" rows="2"></textarea>
              <div class="row">
                <button class="btn xs primary" type="button" (click)="save(n)">Save</button>
                <button class="btn xs ghost" type="button" (click)="editing = null">Cancel</button>
              </div>
            } @else {
              <p class="comment-text">{{ n.text }}</p>
              <div class="row-between muted small-text">
                <span>{{ n.updatedAt | date: 'd MMM, HH:mm' }}</span>
                <div class="row">
                  <button class="link-btn" type="button" (click)="editing = n.id; editText = n.text">Edit</button>
                  <button class="link-btn danger-link" type="button" (click)="remove(n)">Delete</button>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class NotesPanelComponent implements OnInit {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);
  notes: Note[] = [];
  text = '';
  editing: number | null = null;
  editText = '';
  error = '';

  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.notes(this.store.projectId).subscribe({
      next: n => (this.notes = n),
      error: e => (this.error = parseApiError(e).message),
    });
  }
  add(): void {
    const clean = this.text.trim();
    if (!clean) return;
    this.api.addNote(this.store.projectId, clean).subscribe({
      next: () => { this.text = ''; this.error = ''; this.load(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }
  save(n: Note): void {
    const clean = this.editText.trim();
    if (!clean) return;
    this.api.updateNote(this.store.projectId, n.id, clean).subscribe({
      next: () => { this.editing = null; this.error = ''; this.load(); },
      error: e => (this.error = parseApiError(e).message),
    });
  }
  remove(n: Note): void {
    this.api.deleteNote(this.store.projectId, n.id).subscribe({
      next: () => this.load(),
      error: e => (this.error = parseApiError(e).message),
    });
  }
}

// ---------------------------------------------------------------------------------------------- activity

@Component({
  selector: 'app-activity',
  imports: [DatePipe],
  template: `
    <div class="panel-body stack">
      <div class="row-between">
        <h4>Recent activity</h4>
        <button type="button" class="link-btn" (click)="markSeen()" [disabled]="unread === 0">
          Mark all read ({{ unread }})
        </button>
      </div>
      @if (items.length === 0) { <p class="muted small-text">No activity recorded yet.</p> }
      <div>
        @for (n of items; track n.id) {
          <div class="list-item" [class.note-unseen]="!n.seen">
            <span class="small-text">{{ n.text }}</span>
            <span class="muted" style="font-size: 0.76rem;">{{ n.createdAt | date: 'd MMM, HH:mm' }}</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class ActivityPanelComponent implements OnInit, OnDestroy {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);
  items: AppNotification[] = [];
  private sub?: Subscription;

  get unread(): number { return this.items.filter(n => !n.seen).length; }

  ngOnInit(): void {
    this.load();
    this.sub = this.store.events.subscribe(() => setTimeout(() => this.load(), 300));
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  load(): void {
    this.api.notifications(this.store.projectId).subscribe({
      next: n => {
        this.items = n;
        this.store.unreadNotifications = n.filter(x => !x.seen).length;
      },
      error: () => {},
    });
  }

  markSeen(): void {
    this.api.markSeen(this.store.projectId).subscribe({ next: () => this.load() });
  }
}

// ---------------------------------------------------------------------------------------------- approval, payment, delivery

@Component({
  selector: 'app-final',
  imports: [DatePipe, RouterLink, FormsModule],
  template: `
    <section class="delivery-card stack-sm">
      @if (store.final; as f) {
        <div class="row-between">
          <div class="row" style="gap: 0.6rem;">
            <h3>{{ store.isEditor ? 'Delivery & Payment' : 'Review Decision' }}</h3>
            @if (store.project?.agreedAmount !== null && store.project?.agreedAmount !== undefined) {
              <span class="pill subtle">{{ money() }}</span>
            }
          </div>

          @if (!store.isEditor) {
            @if (!f.approved) {
              @if (!confirmingApprove && !requestingRevisions) {
                <div class="row">
                  <button class="btn" [class.primary]="hasFeedback()" type="button"
                          (click)="startRevisions()" [disabled]="busy || !canDecide() || store.revisionLimitReached"
                          [title]="store.revisionLimitReached ? 'All included revision rounds have been used' : 'Send feedback and request a revised video'">
                    Request Revisions{{ feedbackCount() > 0 ? ' (' + feedbackCount() + ')' : '' }}
                  </button>
                  <button class="btn" [class.primary]="!hasFeedback()" type="button"
                          (click)="confirmingApprove = true" [disabled]="busy || !canDecide()">
                    Approve V{{ store.currentVersion?.versionNumber }} as Final
                  </button>
                </div>
              }
            } @else {
              <a class="btn primary" [routerLink]="deliveryRoute()">
                {{ f.canDownload ? 'Go to Download' : 'Make Payment to Unlock' }} &rarr;
              </a>
            }
          } @else {
            @if (f.projectStatus === 'DELIVERED') {
              <span class="pill ok">Delivered (V{{ f.approvedVersionNumber }})</span>
            } @else if (f.canDownload) {
              <span class="pill ok">Unlocked for client download</span>
            } @else if (f.approved) {
              <span class="pill warn">V{{ f.approvedVersionNumber }} approved · Awaiting payment</span>
            } @else {
              <span class="pill subtle">Awaiting client decision</span>
            }
          }
        </div>

        @if (!store.isEditor && !f.approved) {
          @if (!canDecide()) {
            <p class="muted small-text">Switch to the newest ready version to approve or request revisions.</p>
          } @else if (confirmingApprove) {
            <div class="alert warn stack-sm">
              <div>
                <b>Approve Version {{ store.currentVersion?.versionNumber }} as the final video?</b>
                @if (openCount() > 0) {
                  <div class="small-text">Note: {{ openCount() }} unresolved change request(s) remain open on this version.</div>
                }
                <div class="small-text">
                  You will be redirected to the delivery page to {{ f.paymentRequired ? 'make payment and unlock download' : 'download the final video' }}.
                </div>
              </div>
              <div class="row">
                <button class="btn sm primary" type="button" [disabled]="busy" (click)="approve()">
                  {{ busy ? 'Approving...' : 'Confirm & proceed to delivery' }}
                </button>
                <button class="btn sm ghost" type="button" (click)="confirmingApprove = false">Cancel</button>
              </div>
            </div>
          } @else if (requestingRevisions) {
            <form class="alert stack-sm" (ngSubmit)="submitRevisionNote()">
              <b>Request revisions on Version {{ store.currentVersion?.versionNumber }}</b>
              <p class="muted small-text">
                Summarize what needs to change (or add timestamped annotations &amp; voice notes in Comments).
              </p>
              <textarea name="revNote" [(ngModel)]="revisionNote" rows="2" maxlength="2000"
                        placeholder="Describe the changes you need for the next version..."
                        [class.invalid]="!!revisionNoteErr" (input)="revisionNoteErr = ''"></textarea>
              @if (revisionNoteErr) { <span class="field-err">{{ revisionNoteErr }}</span> }
              <div class="row">
                <button class="btn sm primary" type="submit" [disabled]="busy">
                  {{ busy ? 'Sending...' : 'Send revision request' }}
                </button>
                <button class="btn sm ghost" type="button" (click)="requestingRevisions = false">Cancel</button>
              </div>
            </form>
          } @else {
            <p class="muted small-text">
              @if (store.revisionLimitReached) {
                All included revision rounds have been used. Approve V{{ store.currentVersion?.versionNumber }} when ready for release.
              } @else if (hasFeedback()) {
                {{ feedbackCount() }} open note{{ feedbackCount() === 1 ? '' : 's' }} on V{{ store.currentVersion?.versionNumber }}. Send a revision request or approve if ready.
              } @else {
                Request changes with comments or approve V{{ store.currentVersion?.versionNumber }} when ready for release.
              }
            </p>
          }
        } @else if (!store.isEditor && f.approved) {
          <p class="muted small-text">
            Version {{ f.approvedVersionNumber }} is approved.
            {{ f.canDownload ? 'Your download is unlocked in any format.' : 'Complete payment on the delivery page to unlock downloads.' }}
          </p>
        }

        @if (store.isEditor && f.approved && f.paymentRequired && !f.paid) {
          @if (f.directSubmitted) {
            <div class="alert warn stack-sm">
              <div>
                <b>Client submitted a direct payment</b>
                <div class="small-text">Payment reference: <span class="mono">{{ f.directReference }}</span></div>
                <div class="small-text">Check your bank or UPI app, then unlock the client's download.</div>
              </div>
              <div class="row">
                <button class="btn sm primary" type="button" [disabled]="busy" (click)="confirmDirect()">
                  {{ busy ? 'Confirming...' : 'Confirm payment & unlock download' }}
                </button>
              </div>
            </div>
          } @else {
            <div class="row-between">
              <span class="muted small-text">Waiting for client to pay {{ money() }}.</span>
              <button class="btn sm" type="button" [disabled]="busy" (click)="confirmDirect()">
                Mark direct payment received
              </button>
            </div>
          }
        }
      }

      @if (message) { <div class="alert ok">{{ message }}</div> }
      @if (error) { <div class="alert err">{{ error }}</div> }

      @if (approvals.length) {
        <div class="stack-sm" style="padding-top: 0.45rem; border-top: 1px solid var(--line);">
          <h4>Approval history</h4>
          @for (a of approvals; track a.id) {
            <div class="muted small-text">
              Version {{ a.versionNumber }} approved by <b>{{ a.approverName }}</b> on {{ a.approvedAt | date: 'd MMM y, HH:mm' }}
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class FinalPanelComponent implements OnInit, OnDestroy {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);

  approvals: Approval[] = [];
  busy = false;
  confirmingApprove = false;
  requestingRevisions = false;
  revisionNote = '';
  revisionNoteErr = '';
  error = '';
  message = '';
  private sub?: Subscription;

  ngOnInit(): void {
    this.load();
    this.sub = this.store.events.subscribe(e => {
      if (e.type === 'version.approved' || e.type === 'payment.submitted' || e.type === 'payment.verified' || e.type === 'project.delivered') {
        this.load();
      }
    });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  load(): void { this.api.approvals(this.store.projectId).subscribe({ next: a => (this.approvals = a), error: () => {} }); }

  deliveryRoute(): string[] {
    return ['/review', this.auth.review ?? '', 'delivery'];
  }

  money(): string {
    return formatMoney(this.store.project?.agreedAmount, this.store.project?.currency || 'INR');
  }

  openCount(): number {
    return (this.store.summary?.open ?? 0)
      + (this.store.summary?.inProgress ?? 0)
      + (this.store.summary?.awaitingClientClarification ?? 0);
  }

  feedbackCount(): number {
    const clientComments = this.store.comments.filter(c => c.authorType === 'CLIENT' && c.changeRequest?.status !== 'RESOLVED').length;
    return Math.max(this.openCount(), clientComments);
  }

  hasFeedback(): boolean {
    return this.feedbackCount() > 0;
  }

  canDecide(): boolean {
    const v = this.store.currentVersion;
    if (!v || v.status !== 'READY' || v.approved) return false;
    const newest = Math.max(...this.store.versions.filter(x => x.status !== 'FAILED').map(x => x.versionNumber));
    return v.versionNumber === newest;
  }

  startRevisions(): void {
    this.error = '';
    this.message = '';
    if (this.hasFeedback()) {
      this.sendRevisionRequest();
    } else {
      this.revisionNote = '';
      this.revisionNoteErr = '';
      this.requestingRevisions = true;
    }
  }

  submitRevisionNote(): void {
    const clean = this.revisionNote.trim();
    if (!clean) {
      this.revisionNoteErr = 'Describe what needs to change in the next version.';
      return;
    }
    this.sendRevisionRequest(clean);
  }

  private sendRevisionRequest(note?: string): void {
    const v = this.store.currentVersion;
    if (!v) return;
    this.busy = true;
    this.error = '';
    this.api.requestRevisions(this.store.projectId, v.id, note).subscribe({
      next: res => {
        this.busy = false;
        this.requestingRevisions = false;
        this.revisionNote = '';
        this.message = `Revision request sent to your editor (${res.openRequests} item${res.openRequests === 1 ? '' : 's'}). You will receive V${v.versionNumber + 1} here once updated.`;
        this.store.loadComments();
        this.store.reloadProject(false);
      },
      error: e => {
        this.busy = false;
        this.error = parseApiError(e).message;
      },
    });
  }

  approve(): void {
    const v = this.store.currentVersion;
    if (!v) return;
    this.busy = true;
    this.error = '';
    this.api.approve(this.store.projectId, v.id).subscribe({
      next: () => {
        this.busy = false;
        this.confirmingApprove = false;
        this.router.navigate(this.deliveryRoute());
      },
      error: e => { this.busy = false; this.error = parseApiError(e).message; },
    });
  }

  confirmDirect(): void {
    this.busy = true;
    this.error = '';
    this.api.confirmDirectPayment(this.store.projectId).subscribe({
      next: () => {
        this.busy = false;
        this.message = 'Payment confirmed. Client download is now unlocked.';
        this.store.reloadProject(false);
      },
      error: e => { this.busy = false; this.error = parseApiError(e).message; },
    });
  }
}

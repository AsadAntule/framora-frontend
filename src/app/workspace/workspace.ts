import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PROJECT_STATUS_LABEL, ProjectStatus, formatMoney } from '../core/models';
import { ChatPanelComponent } from './chat-panel';
import { CommentsPanelComponent } from './comments-panel';
import {
  ActivityPanelComponent, DashboardPanelComponent, FinalPanelComponent, NotesPanelComponent, SharePanelComponent,
  VersionsPanelComponent,
} from './panels';
import { PlayerComponent } from './player';
import { WorkspaceStore, WorkspaceTab } from './store';

@Component({
  selector: 'app-workspace',
  providers: [WorkspaceStore],
  imports: [
    DatePipe, RouterLink,
    PlayerComponent, CommentsPanelComponent, ChatPanelComponent, VersionsPanelComponent, SharePanelComponent,
    DashboardPanelComponent, NotesPanelComponent, ActivityPanelComponent, FinalPanelComponent,
  ],
  template: `
    @if (store.error) { <div class="alert err">{{ store.error }}</div> }
    @if (!store.ready && !store.error) { <p class="muted">Loading workspace...</p> }

    @if (store.ready && store.project; as p) {
      <div class="ws-shell-inner">
        <div class="ws-header-card">
          <div class="ws-title-row">
            <div class="row" style="gap: 0.6rem;">
              @if (editor) {
                <a routerLink="/projects" class="btn xs ghost" title="Back to all projects">&larr; Projects</a>
                <span class="pill brand">Editor Studio</span>
              }
              <h1 style="font-size: 1.18rem;">{{ p.title }}</h1>
              <span class="pill" [class]="projectPill(p.status)">{{ statusLabel(p.status) }}</span>
            </div>

            <div class="row small-text text-2" style="gap: 0.6rem;">
              <span>{{ editor ? 'Client: ' : 'For ' }}<b>{{ p.clientName }}</b></span>
              <span class="muted">&middot;</span>
              <span class="pill subtle">Revisions: {{ p.usedRevisions }} / {{ p.includedRevisions }}</span>
              @if (p.deadline) {
                <span class="muted">&middot;</span>
                <span>Due {{ p.deadline | date: 'd MMM y' }}</span>
              }
              @if (p.agreedAmount !== null && p.agreedAmount !== undefined) {
                <span class="muted">&middot;</span>
                <span>{{ money(p.agreedAmount, p.currency) }}</span>
              }
              @if (editor) {
                @if (p.reviewLink?.active) {
                  <button type="button" class="btn xs" (click)="copyLink(p.reviewLink!.url)">
                    {{ copied ? 'Link copied ✓' : 'Copy client link' }}
                  </button>
                } @else {
                  <button type="button" class="btn xs primary" (click)="store.activeTab = 'share'">
                    Share with client
                  </button>
                }
                <button type="button" class="btn xs" (click)="editProject.emit()">Edit</button>
                <button type="button" class="btn xs danger" (click)="deleteProject.emit()">Delete</button>
              }
            </div>
          </div>

          @if (!editor && store.newVersionNotice) {
            <div class="next-banner">
              <span class="small-text">
                <b>Version {{ store.newVersionNotice }} is ready:</b> Your updated video is loaded for review.
              </span>
              <button type="button" class="btn xs ghost" (click)="store.newVersionNotice = null">Dismiss</button>
            </div>
          }

          @if (editor && nextPrompt(); as prompt) {
            <div class="next-banner">
              <span class="small-text"><b>Action needed:</b> {{ prompt.text }}</span>
              @if (prompt.actionTab) {
                <button type="button" class="btn xs primary" (click)="store.activeTab = prompt.actionTab">
                  {{ prompt.actionLabel }}
                </button>
              }
            </div>
          }
        </div>

        <div class="studio">
          <div class="left">
            <app-player />
            <app-final />
          </div>

          <aside class="inspector">
            <nav class="inspector-tabs" role="tablist">
              @for (t of tabs(); track t.id) {
                <button type="button" role="tab" [class.on]="store.activeTab === t.id"
                        [attr.aria-selected]="store.activeTab === t.id" (click)="store.activeTab = t.id">
                  <span>{{ t.label }}</span>
                  @if (t.count !== undefined && t.count > 0) {
                    <span class="tab-count" [class.alert-dot]="t.highlight">{{ t.count }}</span>
                  }
                </button>
              }
            </nav>

            @switch (store.activeTab) {
              @case ('comments') { <app-comments /> }
              @case ('chat') { <app-chat /> }
              @case ('versions') { <app-versions /> }
              @case ('share') { <app-share /> }
              @case ('dashboard') { <app-dashboard /> }
              @case ('notes') { <app-notes /> }
              @case ('activity') { <app-activity /> }
            }
          </aside>
        </div>
      </div>
    }
  `,
})
export class WorkspaceComponent implements OnChanges, OnDestroy {
  store = inject(WorkspaceStore);

  @Input({ required: true }) projectId!: number;
  @Input() editor = false;

  @Output() editProject = new EventEmitter<void>();
  @Output() deleteProject = new EventEmitter<void>();

  copied = false;

  ngOnChanges(): void { this.store.init(this.projectId, this.editor); }
  ngOnDestroy(): void { this.store.destroy(); }

  statusLabel(s: ProjectStatus): string { return PROJECT_STATUS_LABEL[s]; }

  projectPill(s: ProjectStatus): string {
    if (s === 'APPROVED' || s === 'PAID' || s === 'DELIVERED') return 'pill ok';
    if (s === 'IN_REVIEW') return 'pill brand';
    return 'pill subtle';
  }

  money(amount: number, currency: string): string { return formatMoney(amount, currency); }

  nextPrompt(): { text: string; actionLabel?: string; actionTab?: WorkspaceTab } | null {
    const p = this.store.project;
    if (!p) return null;
    if (this.store.final?.directSubmitted && !this.store.final?.paid) {
      return {
        text: 'Client submitted a direct payment reference. Confirm receipt below to unlock download.',
      };
    }
    const hasReady = this.store.versions.some(v => v.status === 'READY');
    if (hasReady && !p.reviewLink?.active) {
      return {
        text: 'Video is ready, but no active review link exists for your client.',
        actionLabel: 'Create review link',
        actionTab: 'share',
      };
    }
    return null;
  }

  copyLink(url: string): void {
    navigator.clipboard?.writeText(url).then(() => {
      this.copied = true;
      setTimeout(() => (this.copied = false), 1600);
    });
  }

  tabs(): { id: WorkspaceTab; label: string; count?: number; highlight?: boolean }[] {
    const commentCount = this.store.comments.length;
    const base: { id: WorkspaceTab; label: string; count?: number; highlight?: boolean }[] = [
      { id: 'comments', label: this.editor ? 'Feedback' : 'Comments', count: commentCount },
      { id: 'chat', label: 'Chat' },
    ];
    if (this.editor) {
      base.push(
        { id: 'versions', label: 'Versions', count: this.store.versions.length },
        { id: 'share', label: 'Share' },
        { id: 'dashboard', label: 'Overview' },
        { id: 'notes', label: 'Notes' },
      );
    }
    base.push({
      id: 'activity',
      label: 'Activity',
      count: this.store.unreadNotifications,
      highlight: this.store.unreadNotifications > 0,
    });
    return base;
  }
}

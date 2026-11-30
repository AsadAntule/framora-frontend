import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { ApiService } from '../core/api.service';
import { parseApiError } from '../core/http';
import { Message, formatBytes } from '../core/models';
import { AudioPlayerComponent } from './audio-player';
import { AudioRecorderComponent } from './audio-recorder';
import { WorkspaceStore } from './store';

@Component({
  selector: 'app-chat',
  imports: [FormsModule, DatePipe, AudioRecorderComponent, AudioPlayerComponent],
  template: `
    <div class="panel-body chat-wrap">
      @if (pinned.length) {
        <div class="pinned-box stack-sm">
          <b class="small-text">Pinned</b>
          @for (m of pinned; track m.id) {
            <div class="small-text text-2">{{ m.senderName }}: {{ m.text || m.attachment?.name }}</div>
          }
        </div>
      }

      <div class="messages" #list>
        @if (messages.length === 0) {
          <p class="muted small-text">No messages yet. Discuss schedules, music, or deliverables here.</p>
        }
        @for (m of messages; track m.id) {
          <div class="msg" [class.mine]="m.senderType === myType">
            <div class="row-between" style="gap: 0.4rem;">
              <div class="row" style="gap: 0.35rem;">
                <b class="small-text">{{ m.senderName }}</b>
                <span class="pill" [class.warn]="m.senderType === 'CLIENT'" [class.subtle]="m.senderType !== 'CLIENT'">
                  {{ m.senderType === 'CLIENT' ? 'Client' : 'Editor' }}
                </span>
              </div>
              <div class="row" style="gap: 0.45rem;">
                <span class="muted" style="font-size: 0.74rem;">{{ m.createdAt | date: 'd MMM, HH:mm' }}</span>
                <button type="button" class="link-btn" style="font-size: 0.75rem;" (click)="pin(m)">
                  {{ m.pinned ? 'Unpin' : 'Pin' }}
                </button>
              </div>
            </div>
            @if (m.text) { <p class="comment-text">{{ m.text }}</p> }
            @if (m.attachment; as a) {
              @if (a.contentType.startsWith('image/')) {
                <a [href]="attachmentUrl(m)" target="_blank" rel="noopener">
                  <img class="thumb" [src]="attachmentUrl(m)" [alt]="a.name" />
                </a>
              } @else if (a.contentType.startsWith('audio/')) {
                <app-audio-player style="display: block; margin-top: 0.4rem; min-width: 210px;" [src]="attachmentUrl(m)" />
              } @else {
                <a class="pill brand" style="margin-top: 0.35rem;" [href]="attachmentUrl(m)" target="_blank" rel="noopener">
                  {{ a.name }} ({{ size(a.size) }})
                </a>
              }
            }
          </div>
        }
      </div>

      @if (error) { <div class="alert err" style="margin-bottom: 0.5rem;">{{ error }}</div> }

      <form class="stack-sm" (ngSubmit)="send()">
        <app-audio-recorder [(audio)]="pendingAudio" [disabled]="busy" label="Record voice" />
        <div class="row">
          <input name="text" [(ngModel)]="text" class="grow" maxlength="4000" placeholder="Write a message..." autocomplete="off" />
          <label class="btn sm" title="Attach a reference file (max 25 MB)">
            Attach
            <input type="file" (change)="attach($event)" />
          </label>
          <button class="btn primary sm" type="submit" [disabled]="busy || (!text.trim() && !pendingAudio)">
            {{ busy ? 'Sending...' : 'Send' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class ChatPanelComponent implements OnInit, OnDestroy, AfterViewChecked {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);

  @ViewChild('list') listRef?: ElementRef<HTMLElement>;

  messages: Message[] = [];
  text = '';
  pendingAudio: File | null = null;
  busy = false;
  error = '';
  private sub?: Subscription;
  private stick = true;

  get myType() { return this.store.isEditor ? 'EDITOR' : 'CLIENT'; }
  get pinned(): Message[] { return this.messages.filter(m => m.pinned); }

  ngOnInit(): void {
    this.load();
    this.sub = this.store.events.subscribe(e => {
      if (e.type === 'message.created' || e.type === 'message.updated') this.load();
    });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  ngAfterViewChecked(): void {
    const el = this.listRef?.nativeElement;
    if (el && this.stick) { el.scrollTop = el.scrollHeight; this.stick = false; }
  }

  size(n: number): string { return formatBytes(n); }

  attachmentUrl(m: Message): string {
    return `/api/projects/${this.store.projectId}/messages/${m.id}/attachment` + this.store.mediaQuery;
  }

  load(): void {
    this.api.messages(this.store.projectId, 0, 100).subscribe({
      next: page => { this.messages = [...page.content].reverse(); this.stick = true; },
      error: e => (this.error = parseApiError(e).message),
    });
  }

  send(): void {
    const text = this.text.trim();
    if (!text && !this.pendingAudio) return;
    this.busy = true;
    this.error = '';

    const call = this.pendingAudio
      ? this.api.postAttachment(this.store.projectId, this.pendingAudio, text)
      : this.api.postMessage(this.store.projectId, text);

    call.subscribe({
      next: () => {
        this.text = '';
        this.pendingAudio = null;
        this.busy = false;
        this.load();
      },
      error: e => {
        this.busy = false;
        this.error = parseApiError(e).message;
      },
    });
  }

  attach(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { this.error = 'The file is larger than 25 MB.'; return; }
    this.busy = true;
    this.error = '';
    this.api.postAttachment(this.store.projectId, file, this.text.trim()).subscribe({
      next: () => { this.text = ''; this.busy = false; this.load(); },
      error: e => { this.busy = false; this.error = parseApiError(e).message; },
    });
  }

  pin(m: Message): void {
    this.api.pin(this.store.projectId, m.id, !m.pinned).subscribe({
      next: () => this.load(),
      error: e => (this.error = parseApiError(e).message),
    });
  }
}

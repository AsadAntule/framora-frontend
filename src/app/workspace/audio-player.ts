import { Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';

/**
 * Custom studio-styled audio player that replaces clunky native browser <audio controls> widgets
 * and gracefully handles WebM recordings whose duration is initially Infinity.
 */
@Component({
  selector: 'app-audio-player',
  template: `
    <div class="voice-card">
      <audio #audio [src]="src" preload="metadata"
             (loadedmetadata)="syncMeta()" (durationchange)="syncMeta()"
             (timeupdate)="onTime()" (ended)="onEnded()" (pause)="playing = false" (play)="playing = true"></audio>

      <button type="button" class="voice-play" (click)="toggle()" [attr.aria-label]="playing ? 'Pause voice note' : 'Play voice note'">
        @if (playing) {
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        } @else {
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="7 4 20 12 7 20 7 4" />
          </svg>
        }
      </button>

      <div class="voice-track-wrap" (click)="seekClick($event)">
        <div class="voice-track">
          <div class="voice-fill" [style.width.%]="progressPct()"></div>
        </div>
      </div>

      <span class="mono voice-time">
        {{ formatSec(currentTime) }}@if (duration > 0) { <span class="muted">/ {{ formatSec(duration) }}</span> }
      </span>
    </div>
  `,
})
export class AudioPlayerComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) src!: string;
  @ViewChild('audio') audioRef?: ElementRef<HTMLAudioElement>;

  playing = false;
  currentTime = 0;
  duration = 0;

  ngOnChanges(): void {
    this.playing = false;
    this.currentTime = 0;
    this.duration = 0;
  }

  ngOnDestroy(): void {
    this.audioRef?.nativeElement.pause();
  }

  syncMeta(): void {
    const a = this.audioRef?.nativeElement;
    if (!a) return;
    if (Number.isFinite(a.duration) && a.duration > 0) {
      this.duration = a.duration;
    }
  }

  onTime(): void {
    const a = this.audioRef?.nativeElement;
    if (!a) return;
    this.currentTime = Number.isFinite(a.currentTime) ? a.currentTime : 0;
    if (Number.isFinite(a.duration) && a.duration > 0) {
      this.duration = a.duration;
    }
  }

  onEnded(): void {
    this.playing = false;
    this.currentTime = 0;
  }

  toggle(): void {
    const a = this.audioRef?.nativeElement;
    if (!a) return;
    if (a.paused) {
      void a.play();
    } else {
      a.pause();
    }
  }

  seekClick(ev: MouseEvent): void {
    const a = this.audioRef?.nativeElement;
    if (!a || !this.duration) return;
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
    a.currentTime = ratio * this.duration;
    this.currentTime = a.currentTime;
  }

  progressPct(): number {
    if (!this.duration || this.duration <= 0) return this.playing ? 100 : 0;
    return Math.min(100, Math.max(0, (this.currentTime / this.duration) * 100));
  }

  formatSec(sec: number): string {
    const total = Math.max(0, Math.floor(sec));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}

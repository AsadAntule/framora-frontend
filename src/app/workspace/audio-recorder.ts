import {
  ChangeDetectorRef, Component, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, SimpleChanges, inject,
} from '@angular/core';
import { AudioPlayerComponent } from './audio-player';

/**
 * Studio voice-note recorder using MediaRecorder, with an optional audio file upload fallback
 * and custom preview playback.
 */
@Component({
  selector: 'app-audio-recorder',
  imports: [AudioPlayerComponent],
  template: `
    <div class="audio-rec">
      @if (recording) {
        <div class="voice-rec-bar">
          <span class="rec-dot"></span>
          <span class="small-text">{{ stopping ? 'Finalizing...' : 'Recording' }}</span>
          <span class="mono small-text text-2">{{ elapsedLabel() }}</span>
          <span class="spacer"></span>
          <button type="button" class="btn xs primary" (click)="stop()" [disabled]="stopping">Stop</button>
          <button type="button" class="btn xs ghost" (click)="cancel()">Cancel</button>
        </div>
      } @else if (previewUrl) {
        <div class="row" style="width: 100%; gap: 0.4rem;">
          <app-audio-player class="grow" [src]="previewUrl" />
          <button type="button" class="btn xs ghost" (click)="clear()" title="Discard voice recording">Remove</button>
        </div>
      } @else {
        <div class="row" style="gap: 0.4rem;">
          <button type="button" class="btn xs" (click)="start()" [disabled]="disabled" title="Record a voice note">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
            <span>{{ label }}</span>
          </button>
          <label class="btn xs ghost" title="Upload an audio file (.mp3, .wav, .m4a, .webm, .ogg)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
            <span>Audio file</span>
            <input type="file" accept=".mp3,.wav,.m4a,.webm,.ogg,.aac,audio/*" (change)="pickFile($event)" [disabled]="disabled" />
          </label>
        </div>
      }
      @if (error) { <span class="field-err">{{ error }}</span> }
    </div>
  `,
})
export class AudioRecorderComponent implements OnChanges, OnDestroy {
  private zone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);

  @Input() label = 'Record voice';
  @Input() disabled = false;
  @Input() audio: File | null = null;
  @Output() audioChange = new EventEmitter<File | null>();

  recording = false;
  stopping = false;
  elapsedSec = 0;
  previewUrl: string | null = null;
  error = '';

  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private cancelled = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['audio'] && !this.audio) {
      this.revokePreview();
    }
  }

  ngOnDestroy(): void {
    this.teardownMedia();
    this.revokePreview();
  }

  elapsedLabel(): string {
    const m = Math.floor(this.elapsedSec / 60);
    const s = this.elapsedSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  async start(): Promise<void> {
    this.error = '';
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.error = 'Microphone recording is unavailable in this browser. Use "Audio file" instead.';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.zone.run(() => {
        this.stream = stream;
        const mime = this.pickMimeType();
        this.chunks = [];
        this.cancelled = false;
        this.stopping = false;
        this.elapsedSec = 0;
        const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        this.recorder = rec;

        rec.ondataavailable = ev => {
          if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
        };

        rec.onerror = () => {
          this.zone.run(() => {
            this.teardownMedia();
            this.recording = false;
            this.stopping = false;
            this.error = 'Recording failed. Please try again.';
            this.cdr.detectChanges();
          });
        };

        rec.onstop = () => {
          const finalMime = rec.mimeType || mime || 'audio/webm';
          const captured = [...this.chunks];
          const wasCancelled = this.cancelled;
          this.zone.run(() => {
            this.teardownMedia();
            this.recording = false;
            this.stopping = false;
            if (!wasCancelled && captured.length > 0) {
              const blob = new Blob(captured, { type: finalMime });
              const ext = this.extensionFor(finalMime);
              const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: finalMime });
              if (file.size > 25 * 1024 * 1024) {
                this.error = 'Recording exceeds 25 MB limit.';
              } else {
                this.setFile(file);
              }
            }
            this.cdr.detectChanges();
          });
        };

        rec.start(250);
        this.recording = true;
        this.timer = setInterval(() => {
          this.zone.run(() => {
            this.elapsedSec++;
            this.cdr.markForCheck();
          });
        }, 1000);
        this.cdr.detectChanges();
      });
    } catch {
      this.zone.run(() => {
        this.teardownMedia();
        this.recording = false;
        this.stopping = false;
        this.error = 'Microphone access denied or unavailable. Use "Audio file" instead.';
        this.cdr.detectChanges();
      });
    }
  }

  stop(): void {
    if (this.stopping) return;
    this.stopping = true;
    const rec = this.recorder;
    if (rec && rec.state !== 'inactive') {
      try { rec.requestData(); } catch { /* not supported everywhere */ }
      rec.stop();
    } else {
      this.teardownMedia();
      this.recording = false;
      this.stopping = false;
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.stopping = false;
    this.recording = false;
    const rec = this.recorder;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      this.teardownMedia();
    }
  }

  pickFile(ev: Event): void {
    this.error = '';
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      this.error = 'Audio file is larger than 25 MB.';
      return;
    }
    this.setFile(file);
  }

  clear(): void {
    this.revokePreview();
    this.audio = null;
    this.audioChange.emit(null);
  }

  private setFile(file: File): void {
    this.revokePreview();
    this.previewUrl = URL.createObjectURL(file);
    this.audio = file;
    this.audioChange.emit(file);
  }

  private pickMimeType(): string | undefined {
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    return candidates.find(m => MediaRecorder.isTypeSupported(m));
  }

  private extensionFor(mime: string): string {
    const m = mime.toLowerCase();
    if (m.includes('ogg')) return 'ogg';
    if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
    if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
    if (m.includes('wav')) return 'wav';
    return 'webm';
  }

  private teardownMedia(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    this.recorder = null;
  }

  private revokePreview(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
  }
}

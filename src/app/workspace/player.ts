import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { ApiService } from '../core/api.service';
import { parseApiError } from '../core/http';
import { Comment, Drawing, DrawingTool, Point, Version, formatTime } from '../core/models';
import { WorkspaceStore } from './store';

const FRAME_SECONDS = 1 / 30;
const COLORS = ['#F87171', '#F59E0B', '#34D399', '#4F7CFF', '#FFFFFF'];
const WIDTHS = [
  { value: 2, label: 'Thin' },
  { value: 4, label: 'Medium' },
  { value: 7, label: 'Bold' },
];

/** Draws one annotation on a canvas. Points are 0..1 relative to the frame, so they scale with the player. */
export function paintDrawing(ctx: CanvasRenderingContext2D, d: Drawing, w: number, h: number): void {
  if (!d || !Array.isArray(d.points) || d.points.length < 2 || w <= 0 || h <= 0) return;
  ctx.save();
  const scale = Math.max(0.75, Math.min(1.5, w / 720));
  const stroke = (d.strokeWidth || 3) * scale;
  ctx.strokeStyle = d.color || '#F87171';
  ctx.fillStyle = d.color || '#F87171';
  ctx.lineWidth = stroke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 4;

  const pts = d.points.map(p => ({ x: p.x * w, y: p.y * h }));
  if (d.tool === 'FREEHAND') {
    if (d.strokes && Array.isArray(d.strokes) && d.strokes.length > 0) {
      for (const st of d.strokes) {
        if (!st || st.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(st[0].x * w, st[0].y * h);
        for (let i = 1; i < st.length; i++) {
          ctx.lineTo(st[i].x * w, st[i].y * h);
        }
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        // Detect stroke break (identical coordinate marker)
        if (Math.abs(pts[i].x - pts[i - 1].x) < 0.0001 && Math.abs(pts[i].y - pts[i - 1].y) < 0.0001) {
          ctx.stroke();
          ctx.beginPath();
          if (i + 1 < pts.length) {
            ctx.moveTo(pts[i + 1].x, pts[i + 1].y);
            i++;
          }
        } else {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
      }
      ctx.stroke();
    }
  } else if (d.tool === 'RECTANGLE') {
    const [a, b] = pts;
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  } else {
    const [a, b] = pts;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const head = 8 + stroke * 2.2;
    const shaftEndX = b.x - head * 0.65 * Math.cos(angle);
    const shaftEndY = b.y - head * 0.65 * Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(shaftEndX, shaftEndY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 6), b.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 6), b.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

@Component({
  selector: 'app-player',
  template: `
    <div class="player-card">
      <div class="player-top">
        <div class="version-pills">
          @for (v of store.versions; track v.id) {
            <button type="button" class="v-pill" [class.on]="v.id === store.currentVersionId" (click)="store.selectVersion(v.id)">
              <span class="dot" [style.color]="statusColor(v)"></span>
              <span>V{{ v.versionNumber }}</span>
              @if (v.approved) { <span class="pill ok" style="padding: 0 0.35rem; font-size: 0.68rem;">Approved</span> }
            </button>
          }
          @if (store.versions.length === 0) {
            <span class="muted small-text">No video uploaded</span>
          }
        </div>

        @if (store.isEditor && !isLockedForComments()) {
          <div class="row">
            @if (store.revisionLimitReached) {
              <span class="pill warn" title="All included revision rounds have been used">
                Revision limit reached ({{ store.project?.usedRevisions }}/{{ store.project?.includedRevisions }})
              </span>
            } @else {
              <label class="btn sm primary" [attr.aria-disabled]="uploading">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>{{ uploading ? 'Uploading ' + progress + '%' : (store.versions.length ? 'Upload V' + (store.versions.length + 1) : 'Upload V1') }}</span>
                <input type="file" accept=".mp4,.mov,.m4v,.webm,.mkv,.avi,video/*" (change)="pick($event)" [disabled]="uploading" />
              </label>
            }
          </div>
        }
      </div>

      @if (uploadError) {
        <div class="alert err" style="margin: 0.6rem 0.85rem 0;">{{ uploadError }}</div>
      }
      @if (uploading) {
        <div style="padding: 0.55rem 0.85rem;">
          <div class="progress"><div [style.width.%]="progress"></div></div>
        </div>
      }

      @if (src) {
        <div class="stage-wrap" (contextmenu)="$event.preventDefault()" (dragstart)="$event.preventDefault()">
          <div #stage class="stage" [class.portrait]="isPortrait" [style.aspect-ratio]="ratio" (click)="stageClick()"
               (contextmenu)="$event.preventDefault()">
            <video #video [src]="src" playsinline preload="metadata"
                   controlsList="nodownload noremoteplayback" disablePictureInPicture
                   (contextmenu)="$event.preventDefault()" (dragstart)="$event.preventDefault()"
                   (loadedmetadata)="onMeta()" (timeupdate)="onTime()" (play)="onPlay()" (pause)="onPause()"
                   (seeked)="onSeeked()" (ended)="playing = false"></video>
            <div class="video-shield" (contextmenu)="$event.preventDefault()">
              @if (!store.final?.canDownload) {
                <div class="video-watermark" aria-hidden="true"></div>
              }
            </div>
            <canvas #canvas [class.active]="drawMode"
                    (contextmenu)="$event.preventDefault()"
                    (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)"
                    (pointercancel)="cancelDraw()"></canvas>
          </div>
        </div>

        <div class="player-controls-wrap">
          <div class="seek">
            <input type="range" min="0" [max]="duration * 1000" step="1" [value]="time * 1000"
                   (input)="onScrub($any($event.target).valueAsNumber / 1000)" aria-label="Seek timeline" />
            @if (duration > 0) {
              @for (c of store.comments; track c.id) {
                @if (c.timestampMs !== null) {
                  <button class="marker" type="button"
                          [class.cr]="!!c.changeRequest && c.changeRequest.status !== 'RESOLVED'"
                          [class.resolved]="c.changeRequest?.status === 'RESOLVED'"
                          [class.selected]="c.id === store.activeCommentId"
                          [style.left.%]="markerLeft(c.timestampMs)"
                          [title]="(c.timestampLabel || '') + ' — ' + c.text"
                          (click)="jump(c)"></button>
                }
              }
            }
          </div>

          <div class="controls">
            <button class="btn sm icon-btn" type="button" (click)="step(-1)" title="Previous frame (Left arrow)" aria-label="Previous frame">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="6" y1="5" x2="6" y2="19" />
                <polygon points="18 5 8 12 18 19 18 5" fill="currentColor" />
              </svg>
            </button>
            <button class="btn sm primary" type="button" (click)="toggle()" title="Play / Pause (Space)">
              @if (playing) {
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
                <span>Pause</span>
              } @else {
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <polygon points="6 4 20 12 6 20 6 4" />
                </svg>
                <span>Play</span>
              }
            </button>
            <button class="btn sm icon-btn" type="button" (click)="step(1)" title="Next frame (Right arrow)" aria-label="Next frame">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="5" x2="18" y2="19" />
                <polygon points="6 5 16 12 6 19 6 5" fill="currentColor" />
              </svg>
            </button>

            <span class="mono small-text text-2" style="margin-left: 0.25rem;">
              {{ label(time) }} <span class="muted">/ {{ label(duration) }}</span>
            </span>

            <span class="spacer"></span>

            @if (!store.isEditor && !isLockedForComments()) {
              <button class="btn sm" type="button" [class.primary]="drawMode" (click)="toggleDraw()"
                      title="Pause and sketch directly on this frame (D)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M12 19l7-7 3 3-7 7-3-3z" />
                  <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                </svg>
                <span>{{ drawMode ? 'Done drawing' : (store.pendingDrawing ? 'Edit annotation' : 'Annotate frame') }}</span>
              </button>
            } @else if (store.isEditor && shown) {
              <span class="pill warn">Showing client annotation</span>
            }
          </div>

          @if (drawMode) {
            <div class="tools-bar">
              @for (t of tools; track t.id) {
                <button class="btn xs" type="button" [class.primary]="tool === t.id" (click)="tool = t.id" [title]="t.tip">
                  {{ t.label }}
                </button>
              }
              <span class="tool-sep"></span>
              @for (w of widths; track w.value) {
                <button class="btn xs" type="button" [class.primary]="strokeWidth === w.value" (click)="setStrokeWidth(w.value)">
                  {{ w.label }}
                </button>
              }
              <span class="tool-sep"></span>
              @for (c of colors; track c) {
                <button type="button" class="swatch" [class.sel]="color === c" [style.background]="c"
                        (click)="setColor(c)" [attr.aria-label]="'Colour ' + c"></button>
              }
              <span class="spacer"></span>
              <button class="btn xs" type="button" (click)="undoLastStroke()" [disabled]="strokes.length === 0 && !store.pendingDrawing" title="Undo last stroke">Undo</button>
              <button class="btn xs" type="button" (click)="clearDrawing()" [disabled]="!store.pendingDrawing && !current && strokes.length === 0">Clear</button>
              <span class="small-text" [class.ok-text]="!!store.pendingDrawing" [class.muted]="!store.pendingDrawing">
                @if (store.pendingDrawing) {
                  Ready at {{ formatMs(store.pendingDrawingMs) }} &mdash; {{ strokes.length > 1 ? strokes.length + ' strokes' : 'Annotated' }}
                } @else {
                  Draw freely on the frame (multiple strokes supported)
                }
              </span>
            </div>
          }
        </div>
      } @else {
        @if (!store.currentVersion && store.isEditor) {
          <label class="upload-stage" [class.dragover]="dragging"
                 (dragover)="onDragOver($event)" (dragleave)="dragging = false" (drop)="onDrop($event)">
            <input type="file" accept=".mp4,.mov,.m4v,.webm,.mkv,.avi,video/*" (change)="pick($event)" [disabled]="uploading" />
            <div class="upload-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <h3>Drop your video here, or click to browse</h3>
            <p class="muted small-text">MP4, MOV, WebM, or MKV up to 2 GB.</p>
          </label>
        } @else {
          <div class="upload-stage">
            @if (!store.currentVersion) {
              <h3>Waiting for the editor to upload the video</h3>
              <p class="muted small-text">Once uploaded and ready, it will appear here automatically.</p>
            } @else if (store.currentVersion.status === 'PROCESSING') {
              <h3>Preparing your video</h3>
              <p class="muted small-text">Version {{ store.currentVersion.versionNumber }} is getting ready for playback. This updates automatically.</p>
            } @else if (store.currentVersion.status === 'FAILED') {
              <h3>Version {{ store.currentVersion.versionNumber }} could not be prepared</h3>
              <p class="field-err">{{ store.currentVersion.failureReason || 'Something went wrong preparing this video.' }}</p>
              @if (store.isEditor) {
                <div class="row">
                  <button class="btn sm danger" type="button" (click)="removeFailed(store.currentVersion)" [disabled]="removingFailed">
                    {{ removingFailed ? 'Removing...' : 'Remove failed upload' }}
                  </button>
                  <button class="btn sm" type="button" (click)="store.activeTab = 'versions'">Manage versions</button>
                </div>
              }
            } @else {
              <p class="muted">The video is not available.</p>
            }
          </div>
        }
      }
    </div>
  `,
})
export class PlayerComponent implements OnInit, AfterViewInit, OnDestroy {
  store = inject(WorkspaceStore);
  private api = inject(ApiService);

  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('canvas') canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('stage') stageRef?: ElementRef<HTMLElement>;

  tools: { id: DrawingTool; label: string; tip: string }[] = [
    { id: 'ARROW', label: 'Arrow', tip: 'Point at an element' },
    { id: 'RECTANGLE', label: 'Box', tip: 'Highlight an area' },
    { id: 'FREEHAND', label: 'Pen', tip: 'Draw freely' },
  ];
  widths = WIDTHS;
  colors = COLORS;
  tool: DrawingTool = 'ARROW';
  color = COLORS[0];
  strokeWidth = 4;

  drawMode = false;
  playing = false;
  isPortrait = false;
  duration = 0;
  ratio = '16 / 9';
  time = 0;

  uploading = false;
  progress = 0;
  uploadError = '';
  removingFailed = false;
  dragging = false;

  current: Drawing | null = null;
  shown: Drawing | null = null;
  strokes: Point[][] = [];
  private suppressAutoShow = false;
  private subs: Subscription[] = [];
  private resizeObserver?: ResizeObserver;
  private onResize = () => this.render();

  get src(): string | null {
    const v = this.store.currentVersion;
    return v && v.status === 'READY' ? this.store.mediaUrl(v.previewPath) : null;
  }

  isLockedForComments(): boolean {
    return !!this.store.final?.paid || this.store.final?.projectStatus === 'DELIVERED';
  }

  statusColor(v: Version): string {
    if (v.status === 'READY') return 'var(--ok)';
    if (v.status === 'PROCESSING') return 'var(--warn)';
    return 'var(--err)';
  }

  markerLeft(ms: number): number {
    if (!this.duration) return 0;
    return Math.min(100, Math.max(0, ms / (this.duration * 10)));
  }

  formatMs(ms: number | null): string {
    return formatTime(ms ?? 0);
  }

  ngOnInit(): void {
    this.subs.push(
      this.store.seek.subscribe(({ ms, drawing, commentId }) => {
        this.drawMode = false;
        this.current = null;
        this.strokes = [];
        this.suppressAutoShow = true;
        this.store.activeCommentId = commentId ?? null;
        this.shown = drawing;
        this.seekTo(ms / 1000);
        this.videoRef?.nativeElement.pause();
        this.render();
      }),
      this.store.drawingCleared.subscribe(() => {
        this.current = null;
        this.strokes = [];
        this.drawMode = false;
        this.autoShow();
      }),
    );
    window.addEventListener('resize', this.onResize);
  }

  ngAfterViewInit(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.render());
      if (this.stageRef?.nativeElement) {
        this.resizeObserver.observe(this.stageRef.nativeElement);
      }
    }
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
  }

  @HostListener('window:keydown', ['$event'])
  onKey(ev: KeyboardEvent): void {
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!this.src) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      this.toggle();
    } else if (ev.code === 'ArrowLeft') {
      ev.preventDefault();
      this.step(-1);
    } else if (ev.code === 'ArrowRight') {
      ev.preventDefault();
      this.step(1);
    } else if ((ev.key === 'd' || ev.key === 'D') && !this.store.isEditor && !this.isLockedForComments()) {
      ev.preventDefault();
      this.toggleDraw();
    } else if (ev.key === 'Escape' && this.drawMode) {
      this.drawMode = false;
      this.current = null;
      this.render();
    }
  }

  label(seconds: number): string { return formatTime(seconds * 1000); }

  // ------------------------------------------------------------------ upload from stage

  onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging = true;
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging = false;
    const file = ev.dataTransfer?.files?.[0];
    if (file) this.uploadFile(file);
  }

  pick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.uploadFile(file);
  }

  private uploadFile(file: File): void {
    if (file.size > 2 * 1024 * 1024 * 1024) {
      this.uploadError = 'The video is larger than 2 GB.';
      return;
    }
    this.uploading = true;
    this.progress = 0;
    this.uploadError = '';
    this.api.uploadVersion(this.store.projectId, file).subscribe({
      next: ev2 => {
        if (ev2.type === HttpEventType.UploadProgress && ev2.total) {
          this.progress = Math.round((100 * ev2.loaded) / ev2.total);
        }
        if (ev2.type === HttpEventType.Response) {
          this.uploading = false;
          const created = ev2.body as Version;
          this.store.reloadProject();
          if (created) this.store.selectVersion(created.id);
        }
      },
      error: e => {
        this.uploading = false;
        this.uploadError = parseApiError(e).message;
      },
    });
  }

  removeFailed(v: Version): void {
    this.removingFailed = true;
    this.uploadError = '';
    this.api.deleteVersion(this.store.projectId, v.id).subscribe({
      next: () => {
        this.removingFailed = false;
        this.store.reloadProject();
      },
      error: e => {
        this.removingFailed = false;
        this.uploadError = parseApiError(e).message;
      },
    });
  }

  // ------------------------------------------------------------------ playback

  onMeta(): void {
    const v = this.videoRef!.nativeElement;
    this.duration = Number.isFinite(v.duration) ? v.duration : 0;
    if (v.videoWidth && v.videoHeight) {
      this.ratio = `${v.videoWidth} / ${v.videoHeight}`;
      this.isPortrait = v.videoHeight > v.videoWidth;
    }
    if (this.resizeObserver && this.stageRef?.nativeElement) {
      this.resizeObserver.observe(this.stageRef.nativeElement);
    }
    requestAnimationFrame(() => this.render());
  }

  onTime(): void {
    const v = this.videoRef?.nativeElement;
    if (!v) return;
    this.time = v.currentTime;
    this.store.time = this.time;
  }

  onPlay(): void {
    this.playing = true;
    this.drawMode = false;
    this.current = null;
    this.shown = null;
    this.store.activeCommentId = null;
    this.render();
  }

  onPause(): void {
    this.playing = false;
    if (!this.drawMode && !this.suppressAutoShow) {
      this.autoShow();
    }
  }

  onSeeked(): void {
    this.onTime();
    if (this.suppressAutoShow) {
      this.suppressAutoShow = false;
      this.render();
      return;
    }
    if (!this.playing && !this.drawMode) {
      this.autoShow();
    }
  }

  toggle(): void {
    const v = this.videoRef?.nativeElement;
    if (!v) return;
    if (v.paused) {
      this.drawMode = false;
      this.current = null;
      void v.play();
    } else {
      v.pause();
    }
  }

  stageClick(): void {
    if (!this.drawMode) this.toggle();
  }

  onScrub(seconds: number): void {
    this.suppressAutoShow = false;
    this.store.activeCommentId = null;
    this.seekTo(seconds);
  }

  step(frames: number): void {
    const v = this.videoRef?.nativeElement;
    if (!v) return;
    this.suppressAutoShow = false;
    this.store.activeCommentId = null;
    v.pause();
    this.seekTo(Math.min(Math.max(v.currentTime + frames * FRAME_SECONDS, 0), this.duration));
  }

  seekTo(seconds: number): void {
    const v = this.videoRef?.nativeElement;
    if (!v) return;
    const clamped = Math.min(Math.max(seconds, 0), this.duration || seconds);
    v.currentTime = clamped;
    this.time = clamped;
    this.store.time = clamped;
  }

  jump(c: Comment): void {
    this.store.activeTab = 'comments';
    this.store.seek.next({ ms: c.timestampMs ?? 0, drawing: c.drawing, commentId: c.id });
  }

  private autoShow(): void {
    const ms = this.time * 1000;
    let best: Comment | null = null;
    let bestDist = 400;
    for (const c of this.store.comments) {
      if (!c.drawing || c.timestampMs === null) continue;
      const dist = Math.abs(c.timestampMs - ms);
      if (dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
    this.shown = best?.drawing ?? null;
    this.store.activeCommentId = best?.id ?? null;
    this.render();
  }

  // ------------------------------------------------------------------ drawing

  toggleDraw(): void {
    const v = this.videoRef?.nativeElement;
    this.drawMode = !this.drawMode;
    if (this.drawMode) {
      this.suppressAutoShow = true;
      v?.pause();
      this.shown = null;
      this.store.activeCommentId = null;
      this.store.activeTab = 'comments';
    } else {
      this.suppressAutoShow = false;
      this.current = null;
      if (!this.isPendingOnCurrentFrame()) {
        this.autoShow();
      }
    }
    requestAnimationFrame(() => this.render());
  }

  setColor(c: string): void {
    this.color = c;
    if (this.store.pendingDrawing) {
      this.store.pendingDrawing = { ...this.store.pendingDrawing, color: c };
      this.render();
    }
  }

  setStrokeWidth(w: number): void {
    this.strokeWidth = w;
    if (this.store.pendingDrawing) {
      this.store.pendingDrawing = { ...this.store.pendingDrawing, strokeWidth: w };
      this.render();
    }
  }

  undoLastStroke(): void {
    if (this.strokes.length > 0) {
      this.strokes.pop();
      if (this.strokes.length === 0) {
        this.clearDrawing();
        return;
      }
      const allPoints: Point[] = [];
      for (let i = 0; i < this.strokes.length; i++) {
        const st = this.strokes[i];
        if (i > 0 && allPoints.length > 0) {
          const prevLast = allPoints[allPoints.length - 1];
          allPoints.push({ x: prevLast.x, y: prevLast.y });
        }
        allPoints.push(...st);
      }
      if (this.store.pendingDrawing) {
        this.store.pendingDrawing.points = allPoints;
        this.store.pendingDrawing.strokes = this.strokes;
      }
      this.render();
    } else if (this.store.pendingDrawing) {
      this.clearDrawing();
    }
  }

  clearDrawing(): void {
    this.strokes = [];
    this.current = null;
    this.store.pendingDrawing = null;
    this.store.pendingDrawingMs = null;
    this.render();
  }

  private isPendingOnCurrentFrame(): boolean {
    if (!this.store.pendingDrawing || this.store.pendingDrawingMs === null) return false;
    return Math.abs(this.store.pendingDrawingMs - this.time * 1000) < 400;
  }

  private point(ev: PointerEvent): Point | null {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return {
      x: clamp((ev.clientX - rect.left) / rect.width),
      y: clamp((ev.clientY - rect.top) / rect.height),
    };
  }

  down(ev: PointerEvent): void {
    if (!this.drawMode) return;
    ev.preventDefault();
    const p = this.point(ev);
    if (!p) return;
    this.videoRef?.nativeElement.pause();
    try { (ev.target as HTMLElement).setPointerCapture(ev.pointerId); } catch { /* ignore */ }

    // If already on same frame and using Freehand, retain existing strokes
    if (this.isPendingOnCurrentFrame() && this.tool === 'FREEHAND' && this.store.pendingDrawing?.tool === 'FREEHAND') {
      if (this.strokes.length === 0 && this.store.pendingDrawing.strokes) {
        this.strokes = [...this.store.pendingDrawing.strokes];
      }
    } else if (!this.isPendingOnCurrentFrame() || this.tool !== this.store.pendingDrawing?.tool) {
      this.strokes = [];
      this.store.pendingDrawing = null;
      this.store.pendingDrawingMs = null;
    }

    this.current = { tool: this.tool, color: this.color, strokeWidth: this.strokeWidth, points: [p, p] };
    this.render();
  }

  move(ev: PointerEvent): void {
    if (!this.drawMode || !this.current) return;
    const p = this.point(ev);
    if (!p) return;
    if (this.current.tool === 'FREEHAND') {
      const last = this.current.points[this.current.points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.003 && this.current.points.length < 4000) {
        this.current.points.push(p);
      }
    } else {
      this.current.points = [this.current.points[0], p];
    }
    this.render();
  }

  up(ev: PointerEvent): void {
    if (!this.drawMode || !this.current) return;
    try { (ev.target as HTMLElement).releasePointerCapture(ev.pointerId); } catch { /* ignore */ }
    const d = this.current;
    this.current = null;
    if (!d) return;

    const first = d.points[0];
    const last = d.points[d.points.length - 1];
    const dist = Math.hypot(last.x - first.x, last.y - first.y);
    const tiny = d.tool === 'FREEHAND'
      ? (d.points.length < 3 && dist < 0.01)
      : dist < 0.01;

    if (tiny) {
      this.render();
      return;
    }

    const normalizedPoints = (d.tool === 'FREEHAND' ? d.points : [first, last])
      .map(pt => ({ x: round(pt.x), y: round(pt.y) }));

    const ms = Math.max(0, Math.round((Number.isFinite(this.time) ? this.time : 0) * 1000));

    if (d.tool === 'FREEHAND') {
      this.strokes.push(normalizedPoints);

      // Rebuild points array with duplicate point separator for stroke breaks
      const allPoints: Point[] = [];
      for (let i = 0; i < this.strokes.length; i++) {
        const st = this.strokes[i];
        if (i > 0 && allPoints.length > 0) {
          const prevLast = allPoints[allPoints.length - 1];
          allPoints.push({ x: prevLast.x, y: prevLast.y });
        }
        allPoints.push(...st);
      }

      this.store.pendingDrawing = {
        tool: 'FREEHAND',
        color: d.color,
        strokeWidth: d.strokeWidth,
        points: allPoints,
        strokes: this.strokes,
      };
    } else {
      this.strokes = [];
      this.store.pendingDrawing = {
        tool: d.tool,
        color: d.color,
        strokeWidth: d.strokeWidth,
        points: normalizedPoints,
      };
    }

    this.store.pendingDrawingMs = ms;
    this.store.activeTab = 'comments';
    this.render();
  }

  cancelDraw(): void {
    if (!this.current) return;
    this.current = null;
    this.render();
  }

  private render(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Paint confirmed pending drawing strokes
    if (this.drawMode || (!this.playing && this.isPendingOnCurrentFrame())) {
      if (this.store.pendingDrawing) {
        paintDrawing(ctx, this.store.pendingDrawing, rect.width, rect.height);
      }
    } else if (!this.playing && this.shown) {
      paintDrawing(ctx, this.shown, rect.width, rect.height);
    }

    // 2. Paint current stroke in progress on top
    if (this.current) {
      paintDrawing(ctx, this.current, rect.width, rect.height);
    }
  }
}

function round(n: number): number { return Math.round(n * 10000) / 10000; }

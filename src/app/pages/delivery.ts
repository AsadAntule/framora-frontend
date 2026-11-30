import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, forkJoin } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { parseApiError } from '../core/http';
import { Approval, FinalStatus, Order, Project, Version, formatMoney } from '../core/models';
import { RealtimeService } from '../core/realtime.service';
import { RazorpayModalComponent } from './razorpay-modal';

declare global { interface Window { Razorpay?: any; } }

interface FormatOption {
  id: string;
  title: string;
  desc: string;
}

const FORMAT_OPTIONS: FormatOption[] = [
  { id: 'original', title: 'Original quality', desc: 'Exact file delivered by your editor (fastest download)' },
  { id: 'mp4', title: 'MP4 (Recommended)', desc: 'Works on every phone, computer, and social platform' },
  { id: 'mov', title: 'MOV (QuickTime)', desc: 'Ideal for Apple devices and editing apps' },
  { id: 'webm', title: 'WebM', desc: 'Lightweight format for web browsers' },
  { id: 'mkv', title: 'MKV', desc: 'High-quality video container' },
];

@Component({
  selector: 'app-delivery',
  imports: [DatePipe, FormsModule, RouterLink, RazorpayModalComponent],
  template: `
    <main class="page wide ws-page">
      @if (error) {
        <div class="auth-shell" style="min-height: 60vh;">
          <div class="auth-card stack">
            <h2>Delivery link unavailable</h2>
            <div class="alert err">{{ error }}</div>
          </div>
        </div>
      } @else if (loading) {
        <p class="muted">Loading final delivery...</p>
      } @else if (project && final) {
        <div class="ws-shell-inner">
          <div class="ws-header-card">
            <div class="ws-title-row">
              <div class="row" style="gap: 0.65rem;">
                <span class="pill ok">Approved Final · V{{ final.approvedVersionNumber }}</span>
                <h1 style="font-size: 1.18rem;">{{ project.title }}</h1>
              </div>
              <a [routerLink]="['/review', token]" [queryParams]="{ stay: 1 }" class="btn xs">
                &larr; Back to review room
              </a>
            </div>
          </div>

          <div class="studio">
          <div class="left stack">
            <div class="player-card">
              <div class="player-top">
                <span class="small-text"><b>Version {{ final.approvedVersionNumber }}</b> &mdash; Approved Video</span>
                <span class="pill" [class.ok]="final.canDownload" [class.warn]="!final.canDownload">
                  {{ final.canDownload ? 'Ready to download' : 'Locked until payment' }}
                </span>
              </div>

              @if (previewUrl(); as src) {
                <div class="stage-wrap" (contextmenu)="$event.preventDefault()" (dragstart)="$event.preventDefault()">
                  <div class="stage" [class.portrait]="isPortrait" [style.aspect-ratio]="videoRatio" (contextmenu)="$event.preventDefault()">
                    <video #delivVideo [src]="src" [controls]="final.canDownload" playsinline preload="metadata"
                           controlsList="nodownload noremoteplayback" disablePictureInPicture
                           (loadedmetadata)="onVideoMeta(delivVideo)"
                           (play)="playing = true" (pause)="playing = false" (ended)="playing = false"
                           (contextmenu)="$event.preventDefault()" (dragstart)="$event.preventDefault()"></video>
                    @if (!final.canDownload) {
                      <div class="video-shield" (click)="togglePlay(delivVideo)" (contextmenu)="$event.preventDefault()">
                        <div class="video-watermark" aria-hidden="true"></div>
                      </div>
                    }
                  </div>
                </div>
                @if (!final.canDownload) {
                  <div class="player-controls-wrap">
                    <div class="controls">
                      <button type="button" class="btn sm primary" (click)="togglePlay(delivVideo)">
                        {{ playing ? 'Pause preview' : 'Play preview' }}
                      </button>
                      <span class="muted small-text">Watermarked preview — complete payment to unlock downloads</span>
                    </div>
                  </div>
                }
              } @else {
                <div class="upload-stage">
                  <p class="muted">Preview is unavailable. You can download the video once unlocked.</p>
                </div>
              }
            </div>

            @if (latestApproval; as a) {
              <div class="card row-between">
                <span class="small-text text-2">
                  Approved by <b>{{ a.approverName }}</b> on {{ a.approvedAt | date: 'd MMM y, HH:mm' }}
                </span>
                <span class="pill ok">Approved</span>
              </div>
            }
          </div>

          <aside class="inspector">
            <div class="panel-body stack" style="max-height: none;">
              @if (final.paymentRequired && !final.paid) {
                <div class="stack-sm">
                  <h2>Complete payment to unlock</h2>
                  <p class="muted small-text">
                    Complete your payment to download the full-quality video.
                  </p>
                </div>

                <div class="card stack-sm" style="background: var(--surface-2);">
                  <div class="row-between">
                    <span class="text-2 small-text">Total due</span>
                    <b style="font-size: 1.25rem;">{{ money() }}</b>
                  </div>
                </div>

                <div class="card stack-sm rzp-pay-card">
                  <div class="row-between">
                    <div>
                      <div class="rzp-badge-pill">
                        <span class="rzp-dot"></span>
                        <span>Instant Escrow Payment</span>
                      </div>
                      <h3 style="margin-top: 0.35rem;">Pay via Razorpay</h3>
                    </div>
                    <div class="rzp-logo-chip">
                      <span class="rzp-r">R</span>
                      <span class="rzp-text">Razorpay</span>
                    </div>
                  </div>
                  <p class="muted small-text">
                    Pay securely with UPI (GPay, PhonePe, Paytm), Cards, or Netbanking. Your video unlocks immediately.
                  </p>
                  <div class="rzp-methods-strip">
                    <span class="rzp-tag">UPI / QR</span>
                    <span class="rzp-tag">Google Pay</span>
                    <span class="rzp-tag">PhonePe</span>
                    <span class="rzp-tag">Cards</span>
                    <span class="rzp-tag">Netbanking</span>
                  </div>
                  <button type="button" class="btn primary rzp-pay-btn" [disabled]="busy" (click)="payGateway()">
                    <span class="lock-icon">🔒</span>
                    {{ busy ? 'Opening Razorpay checkout...' : 'Pay ' + money() + ' & Unlock Video' }}
                  </button>
                  <span class="muted small-text" style="text-align: center; font-size: 0.74rem;">
                    256-bit SSL encrypted • Razorpay Escrow Protection
                  </span>
                </div>

                <div class="card stack-sm">
                  <h3>Pay Directly (UPI / Bank Transfer)</h3>
                  <p class="muted small-text">
                    Send payment directly to your editor, then share your payment reference so they can unlock your download.
                  </p>

                  @if (project.paymentInstructions) {
                    <div class="alert" style="white-space: pre-wrap;">{{ project.paymentInstructions }}</div>
                  } @else {
                    <p class="muted small-text">Use the UPI ID or bank details shared by your editor.</p>
                  }

                  @if (final.directSubmitted) {
                    <div class="alert warn stack-sm">
                      <b>Waiting for confirmation</b>
                      <span class="small-text">Reference: <span class="mono">{{ final.directReference }}</span></span>
                      <span class="small-text">Your download will unlock automatically as soon as your editor confirms receipt.</span>
                    </div>
                  }

                  <form class="stack-sm" (ngSubmit)="submitDirect()">
                    <div class="field">
                      <label class="field-label" for="utr-ref">Transaction ID / Payment reference</label>
                      <input id="utr-ref" name="ref" [(ngModel)]="directRef" maxlength="100"
                             placeholder="e.g. 412398765432" [class.invalid]="!!refError"
                             (input)="refError = ''" />
                      @if (refError) { <span class="field-err">{{ refError }}</span> }
                    </div>
                    <button type="submit" class="btn sm" [disabled]="busy || !directRef.trim()">
                      {{ final.directSubmitted ? 'Update reference' : 'Submit payment reference' }}
                    </button>
                  </form>
                </div>
              } @else {
                <div class="stack-sm">
                  <span class="pill ok" style="align-self: flex-start;">Unlocked</span>
                  <h2>Download your video</h2>
                  <p class="muted small-text">
                    Choose the format you prefer before downloading.
                  </p>
                </div>

                <div class="stack-sm">
                  @for (opt of availableFormatOptions(); track opt.id) {
                    <label class="card stack-sm" style="cursor: pointer; padding: 0.7rem 0.85rem;"
                           [style.border-color]="selectedFormat === opt.id ? 'var(--brand)' : ''"
                           [style.background]="selectedFormat === opt.id ? 'var(--brand-soft)' : ''">
                      <div class="row">
                        <input type="radio" name="fmt" [value]="opt.id" [(ngModel)]="selectedFormat"
                               style="width: auto; margin: 0; accent-color: var(--brand); box-shadow: none;" />
                        <b>{{ opt.title }}</b>
                      </div>
                      <span class="muted small-text">{{ opt.desc }}</span>
                    </label>
                  }
                </div>

                <a class="btn primary" [href]="downloadUrl()" (click)="onDownloadClick()">
                  Download {{ selectedFormatTitle() }}
                </a>

                @if (selectedFormat !== 'original') {
                  <p class="muted small-text">Converting to {{ selectedFormat.toUpperCase() }} may take a few seconds before the file save dialog starts.</p>
                }

                @if (final.projectStatus === 'DELIVERED') {
                  <div class="alert ok">Delivered — you can re-download in any format above whenever needed.</div>
                }

                <div class="card stack-sm" style="background: rgba(82, 143, 240, 0.05); border: 1px dashed rgba(82, 143, 240, 0.28); margin-top: 0.6rem;">
                  <div class="row-between">
                    <span class="small-text text-2">Razorpay Escrow Demo</span>
                    <button type="button" class="btn xs outline" (click)="openDemoRazorpay()">
                      Test Razorpay Checkout
                    </button>
                  </div>
                </div>
              }

              @if (actionMsg) { <div class="alert ok">{{ actionMsg }}</div> }
              @if (actionErr) { <div class="alert err">{{ actionErr }}</div> }
            </div>
          </aside>
        </div>
        </div>
      }

      <app-razorpay-modal
        [isOpen]="showRazorpayModal"
        [order]="currentOrder"
        [projectTitle]="project?.title || ''"
        [formattedAmount]="formattedAmountString()"
        (paymentCompleted)="onRazorpayCompleted($event)"
        (closed)="showRazorpayModal = false" />
    </main>
  `,
})
export class DeliveryPageComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private realtime = inject(RealtimeService);

  token = '';
  projectId = 0;
  loading = true;
  error = '';

  project: Project | null = null;
  versions: Version[] = [];
  final: FinalStatus | null = null;
  approvals: Approval[] = [];

  selectedFormat = 'original';
  directRef = '';
  refError = '';
  busy = false;
  actionMsg = '';
  actionErr = '';

  videoRatio = '16 / 9';
  isPortrait = false;
  playing = false;

  showRazorpayModal = false;
  currentOrder: Order | null = null;

  onVideoMeta(v: HTMLVideoElement): void {
    if (v.videoWidth && v.videoHeight) {
      this.videoRatio = `${v.videoWidth} / ${v.videoHeight}`;
      this.isPortrait = v.videoHeight > v.videoWidth;
    }
  }

  togglePlay(v: HTMLVideoElement): void {
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }

  private sub?: Subscription;

  get latestApproval(): Approval | null {
    return this.approvals[0] ?? null;
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    this.auth.setReviewToken(this.token);
    this.api.session().subscribe({
      next: s => {
        if (s.type !== 'CLIENT' || s.projectId == null) {
          this.error = 'This link is not valid.';
          this.loading = false;
          return;
        }
        this.projectId = s.projectId;
        this.loadData();
        this.sub = this.realtime.watch(this.projectId, false).subscribe(e => {
          if (e.type === 'payment.verified' || e.type === 'payment.submitted' || e.type === 'project.delivered' || e.type === 'version.approved') {
            this.refreshStatus();
          }
        });
      },
      error: e => {
        this.error = parseApiError(e).message;
        this.loading = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  private loadData(): void {
    forkJoin({
      project: this.api.project(this.projectId),
      versions: this.api.versions(this.projectId),
      final: this.api.finalStatus(this.projectId),
      approvals: this.api.approvals(this.projectId),
    }).subscribe({
      next: r => {
        this.project = r.project;
        this.versions = r.versions;
        this.final = r.final;
        this.approvals = r.approvals;
        this.loading = false;
        if (!r.final.approved) {
          this.router.navigate(['/review', this.token]);
          return;
        }
        if (r.final.directReference && !this.directRef) {
          this.directRef = r.final.directReference;
        }
      },
      error: e => {
        this.error = parseApiError(e).message;
        this.loading = false;
      },
    });
  }

  private refreshStatus(): void {
    forkJoin({
      project: this.api.project(this.projectId),
      final: this.api.finalStatus(this.projectId),
      approvals: this.api.approvals(this.projectId),
    }).subscribe({
      next: r => {
        this.project = r.project;
        this.final = r.final;
        this.approvals = r.approvals;
        if (r.final.canDownload && this.actionMsg === '') {
          this.actionMsg = 'Payment verified. Download unlocked!';
        }
      },
      error: () => {},
    });
  }

  previewUrl(): string | null {
    const vid = this.final?.approvedVersionId;
    const v = this.versions.find(x => x.id === vid) ?? this.versions[this.versions.length - 1];
    if (!v || !v.previewPath) return null;
    return `${v.previewPath}?reviewToken=${encodeURIComponent(this.token)}`;
  }

  money(): string {
    return formatMoney(this.project?.agreedAmount, this.project?.currency || 'INR');
  }

  availableFormatOptions(): FormatOption[] {
    const allowed = new Set(this.final?.availableFormats ?? ['original']);
    return FORMAT_OPTIONS.filter(o => allowed.has(o.id));
  }

  selectedFormatTitle(): string {
    return FORMAT_OPTIONS.find(o => o.id === this.selectedFormat)?.title ?? 'Video';
  }

  downloadUrl(): string {
    return `/api/projects/${this.projectId}/final/download?format=${encodeURIComponent(this.selectedFormat)}&reviewToken=${encodeURIComponent(this.token)}`;
  }

  onDownloadClick(): void {
    setTimeout(() => this.refreshStatus(), 1800);
  }

  submitDirect(): void {
    const clean = this.directRef.trim();
    if (!clean) {
      this.refError = 'Please enter your transaction ID or payment reference.';
      return;
    }
    this.busy = true;
    this.actionErr = '';
    this.actionMsg = '';
    this.api.submitDirectPayment(this.projectId, clean).subscribe({
      next: () => {
        this.busy = false;
        this.actionMsg = 'Reference sent to your editor. Waiting for confirmation.';
        this.refreshStatus();
      },
      error: e => {
        this.busy = false;
        const parsed = parseApiError(e);
        this.actionErr = parsed.message;
        if (parsed.fieldErrors['reference']) this.refError = parsed.fieldErrors['reference'];
      },
    });
  }

  formattedAmountString(): string {
    if (this.currentOrder?.amountMinor) {
      return (this.currentOrder.amountMinor / 100).toFixed(2);
    }
    if (this.project?.agreedAmount != null) {
      return Number(this.project.agreedAmount).toFixed(2);
    }
    return '500.00';
  }

  openDemoRazorpay(): void {
    this.currentOrder = {
      provider: 'mock',
      orderId: 'order_demo_' + Math.random().toString(36).substring(2, 9),
      amountMinor: Math.round(((this.project?.agreedAmount ?? 500) as number) * 100),
      currency: this.project?.currency || 'INR',
      publicKey: 'rzp_test_demo',
    };
    this.showRazorpayModal = true;
  }

  payGateway(): void {
    this.busy = true;
    this.actionErr = '';
    this.actionMsg = '';
    this.api.createOrder(this.projectId).subscribe({
      next: order => {
        this.busy = false;
        this.currentOrder = order;
        // In mock mode (or test mode), open our Razorpay interactive test modal!
        if (order.provider === 'mock') {
          this.showRazorpayModal = true;
          return;
        }
        // If live Razorpay key is configured
        this.openRazorpay(order);
      },
      error: e => {
        this.busy = false;
        this.actionErr = parseApiError(e).message;
      },
    });
  }

  onRazorpayCompleted(event: { orderId: string; paymentId: string; signature: string }): void {
    this.busy = true;
    this.actionMsg = 'Verifying payment with Framora Escrow...';
    this.showRazorpayModal = false;

    if (this.currentOrder?.provider === 'mock') {
      this.api.mockPay(this.projectId, event.orderId).subscribe({
        next: () => {
          this.busy = false;
          this.actionMsg = 'Payment verified via Razorpay! Full video unlocked.';
          this.refreshStatus();
        },
        error: e => {
          this.busy = false;
          this.actionErr = parseApiError(e).message;
        },
      });
    } else {
      this.api.verifyPayment(this.projectId, event.orderId, event.paymentId, event.signature).subscribe({
        next: () => {
          this.busy = false;
          this.actionMsg = 'Payment verified via Razorpay! Full video unlocked.';
          this.refreshStatus();
        },
        error: e => {
          this.busy = false;
          this.actionErr = parseApiError(e).message;
        },
      });
    }
  }

  private openRazorpay(order: { orderId: string; amountMinor: number; currency: string; publicKey: string }): void {
    const open = () => {
      const rz = new window.Razorpay!({
        key: order.publicKey,
        order_id: order.orderId,
        amount: order.amountMinor,
        currency: order.currency,
        name: 'Framora',
        description: this.project?.title,
        handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          this.api.verifyPayment(this.projectId, r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature).subscribe({
            next: () => {
              this.busy = false;
              this.actionMsg = 'Payment verified. Download unlocked!';
              this.refreshStatus();
            },
            error: e => { this.busy = false; this.actionErr = parseApiError(e).message; },
          });
        },
        modal: { ondismiss: () => { this.busy = false; } },
      });
      rz.open();
    };
    if (window.Razorpay) { open(); return; }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = open;
    script.onerror = () => { this.busy = false; this.actionErr = 'Payment window could not be loaded.'; };
    document.body.appendChild(script);
  }
}

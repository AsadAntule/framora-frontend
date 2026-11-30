import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChild,
  ViewChildren,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

interface HeroBeat {
  timeLabel: string;
  author: string;
  tag: string;
  note: string;
  showVoice: boolean;
  unlocked: boolean;
  accent: 'blue' | 'red' | 'gold';
}

interface StatCounter {
  label: string;
  target: number;
  detail: string;
  color: string;
  current: number;
}

interface ScrubWord {
  text: string;
  highlight?: 'hl-blue' | 'hl-red' | 'hl-gold';
}

interface StoryStep {
  id: number;
  tag: string;
  title: string;
  desc: string;
  colorClass: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="lp-root">
      <!-- 1. HERO: CLIP-PATH REVEAL + PARALLAX AUTO-PLAYING REVIEW STAGE -->
      <section class="lp-section lp-hero">
        <div>
          <div class="lp-triad-tag">
            <span class="lp-triad-dots" aria-hidden="true">
              <span class="d-blue"></span>
              <span class="d-red"></span>
              <span class="d-gold"></span>
            </span>
            <span>Shared Video Review &amp; Final Delivery</span>
          </div>

          <h1 class="lp-h1">
            <span class="lp-mask-line"><span>Review with clarity.</span></span>
            <span class="lp-mask-line d2">
              <span class="lp-underline">Deliver with trust.</span>
            </span>
          </h1>

          <p class="lp-lead">
            Give editors and clients one shared space where every cut shines. Clients pinpoint feedback directly on the
            video with zero accounts needed, revisions stay crystal clear, and finished files release seamlessly once
            approved and paid.
          </p>

          <div class="lp-cta-row">
            @if (auth.isLoggedIn) {
              <a class="btn primary lp-btn-lg" [routerLink]="auth.role === 'ADMIN' ? '/admin' : '/projects'">
                Open Studio Workspace
              </a>
            } @else {
              <a class="btn primary lp-btn-lg" routerLink="/login" [queryParams]="{ mode: 'register' }">
                Start Free Workspace
              </a>
              <a class="btn lp-btn-lg" routerLink="/login">Sign in</a>
            }
          </div>

          <form class="lp-link-opener" (ngSubmit)="openClientLink()">
            <input
              [(ngModel)]="reviewInput"
              name="reviewInput"
              placeholder="Paste a private review link or access code…"
              aria-label="Private review link or access code"
            />
            <button type="submit" class="btn primary">Open Link</button>
          </form>
        </div>

        <!-- Auto-playing visual product showcase with subtle scroll parallax -->
        <div class="lp-showcase" [style.transform]="heroParallax" aria-label="Animated preview of Framora review room">
          <div class="lp-showcase-bar">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="pill brand">Cut 01</span>
              <strong style="font-size:13px; color:#f8fafc;">Launch Film</strong>
            </div>
            <span style="font-size:12px; color:var(--muted);">
              {{ currentBeat.unlocked ? 'Approved & Ready to Download' : 'Shared Preview Room' }}
            </span>
          </div>

          <div class="lp-viewport">
            <div class="lp-cinema-shapes" aria-hidden="true">
              <div class="lp-shape lp-shape-blue"></div>
              <div class="lp-shape lp-shape-red"></div>
              <div class="lp-shape lp-shape-gold"></div>
            </div>

            <div class="lp-watermark-glide" [class.unlocked]="currentBeat.unlocked" aria-hidden="true">
              <span class="lp-watermark-text">FRAMORA PREVIEW</span>
            </div>

            @if (!currentBeat.unlocked) {
              <svg class="lp-hero-svg" viewBox="0 0 640 400" aria-hidden="true">
                <path
                  class="lp-sketch-path"
                  d="M 150 215 C 185 110, 325 100, 365 175 L 430 175 M 414 160 L 432 175 L 414 190"
                  fill="none"
                  stroke="#ff4a2b"
                  stroke-width="4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            }

            <div class="lp-float-glass lp-float-note">
              <div style="min-width:0;">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                  <strong style="font-size:12.5px; color:#ffffff;">{{ currentBeat.author }}</strong>
                  <span
                    class="pill"
                    [style.borderColor]="
                      currentBeat.accent === 'red'
                        ? 'rgba(255,74,43,0.5)'
                        : currentBeat.accent === 'gold'
                          ? 'rgba(226,199,153,0.5)'
                          : 'rgba(245,243,237,0.4)'
                    "
                    [style.color]="
                      currentBeat.accent === 'red'
                        ? '#ffb3a6'
                        : currentBeat.accent === 'gold'
                          ? '#f1dfb9'
                          : '#f5f3ed'
                    "
                  >
                    {{ currentBeat.tag }}
                  </span>
                </div>
                <p style="margin:0; font-size:13px; color:#e2e8f0; line-height:1.4;">{{ currentBeat.note }}</p>
              </div>

              @if (currentBeat.showVoice) {
                <div class="lp-waveform" aria-hidden="true">
                  @for (h of voiceBars; track $index) {
                    <span [style.height.px]="h"></span>
                  }
                </div>
              }
            </div>
          </div>

          <div class="lp-playback-strip" aria-hidden="true">
            <span class="mono" style="font-size:12px; color:#cbd5e1;">{{ currentBeat.timeLabel }}</span>
            <div class="lp-progress-rail">
              <div class="lp-progress-sweep"></div>
            </div>
            <span style="font-size:12px; color:var(--muted);">0:32</span>
          </div>
        </div>
      </section>

      <!-- 2. SEAMLESS ANIMATED MARQUEE STRIP -->
      <div class="lp-marquee-wrap" aria-hidden="true">
        <div class="lp-marquee-track">
          @for (item of marqueeLoop; track $index) {
            <span class="lp-marquee-item">
              <span
                class="lp-marquee-sep"
                [style.background]="$index % 3 === 0 ? 'var(--brand)' : $index % 3 === 1 ? 'var(--brand-2)' : 'var(--brand-3)'"
              ></span>
              {{ item }}
            </span>
          }
        </div>
      </div>

      <!-- 3. SCROLL-SCRUBBED KINETIC STATEMENT BAND -->
      <section #manifestoEl class="lp-section lp-manifesto">
        <div class="lp-triad-tag" style="margin-bottom:1.1rem;">
          <span class="lp-triad-dots" aria-hidden="true">
            <span class="d-blue"></span>
            <span class="d-red"></span>
            <span class="d-gold"></span>
          </span>
          <span>Built For Mutual Trust</span>
        </div>

        <p class="lp-manifesto-text">
          @for (w of manifestoWords; track $index) {
            <span
              [class]="'lp-scrub-word ' + (w.highlight || '')"
              [class.lit]="manifestoLitCount > $index"
            >{{ w.text }}</span>
          }
        </p>
      </section>

      <!-- 4. STICKY PINNED PARALLAX WALKTHROUGH (SCROLL-CHOREOGRAPHED CURTAIN STAGE) -->
      <section id="workflow" class="lp-section" style="padding-top:2.5rem;">
        <div class="lp-section-head">
          <h2>From first preview to final cut, every step stays aligned.</h2>
          <p>
            Scroll through the sequence to watch how clients see progress effortlessly and editors stay in flow.
          </p>
        </div>

        <div class="lp-pinned-grid">
          <div class="lp-story-steps">
            @for (st of storySteps; track st.id) {
              <article
                #storyEl
                [class]="'lp-story-step ' + st.colorClass"
                [class.active]="activeStory === st.id"
              >
                <span class="lp-step-tag" [style.color]="st.id === 1 || st.id === 4 ? 'var(--brand)' : st.id === 2 ? 'var(--brand-2)' : 'var(--brand-3)'">
                  {{ st.tag }}
                </span>
                <h3>{{ st.title }}</h3>
                <p>{{ st.desc }}</p>
              </article>
            }
          </div>

          <div class="lp-pinned-stage">
            <div class="lp-pinned-card">
              <div class="lp-showcase-bar">
                <strong style="font-size:13px; color:#f8fafc;">{{ storySteps[activeStory - 1]?.title }}</strong>
                <span class="mono" style="font-size:12px; color:var(--muted);">0{{ activeStory }} / 04</span>
              </div>

              @switch (activeStory) {
                @case (1) {
                  <div class="lp-curtain-pane">
                    <div class="lp-mini-deck" style="max-width:340px; margin:0 auto;">
                      <div class="lp-mini-cut" style="height:44px; font-size:0.88rem; padding:0 14px;">
                        <span>Draft Review Stream</span>
                        <span style="color:#ffb3a6;">Watermarked</span>
                      </div>
                      <div class="lp-mini-cut sec" style="height:44px; font-size:0.88rem; padding:0 14px;">
                        <span>Clean Originals</span>
                        <span>Ready on Sign-Off</span>
                      </div>
                    </div>
                    <p style="margin:0 auto; max-width:38ch; text-align:center; color:var(--text-2); font-size:0.92rem;">
                      Upload once to spin up an instant review link while keeping unmarked copies safe for final delivery.
                    </p>
                  </div>
                }

                @case (2) {
                  <div class="lp-curtain-pane">
                    <div style="position:relative; height:160px; border-radius:12px; background:#07090e; border:1px solid var(--line); overflow:hidden; display:grid; place-items:center;">
                      <svg viewBox="0 0 280 120" style="width:100%; height:100%;" aria-hidden="true">
                        <path
                          class="lp-sketch-path"
                          d="M 40 86 C 78 24, 140 20, 178 60 L 218 60"
                          fill="none"
                          stroke="#ff4a2b"
                          stroke-width="3.6"
                          stroke-linecap="round"
                        />
                        <circle cx="228" cy="60" r="12" fill="rgba(255,74,43,0.22)" stroke="#ff4a2b" stroke-width="2.5" />
                      </svg>
                      <div class="lp-waveform" style="position:absolute; bottom:14px; left:16px;" aria-hidden="true">
                        @for (h of voiceBars; track $index) {
                          <span [style.height.px]="h"></span>
                        }
                      </div>
                    </div>
                    <p style="margin:0 auto; max-width:38ch; text-align:center; color:var(--text-2); font-size:0.92rem;">
                      Draw straight over any frame or leave voice memos — giving editors clear direction on the very first pass.
                    </p>
                  </div>
                }

                @case (3) {
                  <div class="lp-curtain-pane">
                    <div class="lp-rounds-row" style="max-width:320px; margin:0 auto; gap:10px;">
                      <div class="lp-round-box r1" style="height:52px; font-size:0.86rem;">V1</div>
                      <div class="lp-round-box r2" style="height:52px; font-size:0.86rem;">V2</div>
                      <div class="lp-round-box r3" style="height:52px; font-size:0.86rem;">V3</div>
                      <div class="lp-round-box r4" style="height:52px; font-size:0.86rem;">✓</div>
                    </div>
                    <p style="margin:0 auto; max-width:38ch; text-align:center; color:var(--text-2); font-size:0.92rem;">
                      Follow every version cleanly — whether your agreement includes set rounds or unlimited revisions — until sign-off.
                    </p>
                  </div>
                }

                @case (4) {
                  <div class="lp-curtain-pane">
                    <div class="lp-export-stack" style="max-width:360px; margin:0 auto; gap:10px;">
                      @for (fmt of ['Original', '4K Master', 'Desktop HD', 'Portrait 9:16', 'Mobile']; track fmt) {
                        <span class="lp-export-chip" style="padding:7px 14px; font-size:0.82rem;">{{ fmt }}</span>
                      }
                    </div>
                    <p style="margin:0 auto; max-width:38ch; text-align:center; color:var(--text-2); font-size:0.92rem;">
                      Approved cuts unlock all five publish-ready sizes smoothly once payment clears inside the same workspace.
                    </p>
                  </div>
                }
              }
            </div>
          </div>
        </div>
      </section>

      <!-- 5. COUNTER-SCROLL RAIL + PRIMARY TRIAD NUMBERS -->
      <section class="lp-section" style="padding-top:1.5rem; padding-bottom:2.5rem;" #revealEl>
        <div class="lp-triad-rail" aria-hidden="true">
          <div class="lp-triad-rail-inner" [style.transform]="railTransform"></div>
        </div>
        <div class="lp-stats-band reveal-up">
          @for (s of stats; track s.label) {
            <div class="lp-stat-card">
              <div class="lp-stat-num" [style.color]="s.color">{{ s.current }}</div>
              <div style="font-size:1.04rem; font-weight:700; color:var(--text); margin-top:4px;">{{ s.label }}</div>
              <div style="font-size:0.88rem; color:var(--text-2); line-height:1.5;">{{ s.detail }}</div>
            </div>
          }
        </div>
      </section>

      <!-- 6. BALANCED FOR EDITORS & CLIENTS -->
      <section id="features" class="lp-section" #revealEl>
        <div class="lp-section-head reveal-up">
          <h2>Designed equally for clients and editors.</h2>
          <p>
            Clients enjoy effortless reviews and confident final handoff; editors work faster with organized notes and
            clear sign-off.
          </p>
        </div>

        <div class="lp-roles-grid reveal-up">
          <div class="lp-role-card">
            <span class="lp-step-tag" style="color:var(--brand);">For Video Editors</span>
            <h3 style="font-size:1.35rem;">Clean workflow from draft to release</h3>
            <p style="color:var(--text-2); font-size:0.94rem; line-height:1.6;">
              Turn scattered feedback into clear checklists, manage unlimited or project-agreed revisions cleanly, and
              deliver masters with confidence.
            </p>
            <ul class="lp-check-list">
              <li>Automatic watermarked previews while drafts are in review</li>
              <li>Frame-pinned sketches and voice clips organized by cut</li>
              <li>Flexible round tracking supporting included or unlimited revisions</li>
              <li>Guided payment confirmation linked directly to clean release</li>
            </ul>
          </div>

          <div class="lp-role-card gold">
            <span class="lp-step-tag" style="color:var(--brand-3);">For Clients</span>
            <h3 style="font-size:1.35rem;">Effortless reviews and ready-made exports</h3>
            <p style="color:var(--text-2); font-size:0.94rem; line-height:1.6;">
              Review cuts in seconds with zero accounts, communicate exact visual tweaks effortlessly, and receive every
              format ready to post.
            </p>
            <ul class="lp-check-list">
              <li>Instant browser review via one private link — zero sign-up</li>
              <li>Draw directly on any frame or send a quick voice note</li>
              <li>Compare every cut cleanly and approve when it shines</li>
              <li>Receive Original, 4K, Desktop, Portrait, and Mobile downloads after release</li>
            </ul>
          </div>
        </div>
      </section>

      <!-- 7. PRICING SECTION -->
      <section id="pricing" class="lp-section lp-pricing-section" #revealEl>

        <div class="lp-section-head reveal-up" style="margin-bottom:3rem;">
          <div class="lp-triad-tag">
            <span class="lp-triad-dots" aria-hidden="true">
              <span class="d-blue"></span><span class="d-red"></span><span class="d-gold"></span>
            </span>
            <span>Pricing</span>
          </div>
          <h2 class="lp-section-h2">Simple. Honest. Yours.</h2>
          <p class="lp-section-sub">Start free, upgrade when it pays off.</p>
        </div>

        <div class="lp-price-cards">

          <!-- FREE -->
          <div class="lp-pc">
            <div class="lp-pc-top">
              <span class="lp-pc-badge">Free</span>
              <div class="lp-pc-price-row">
                <span class="lp-pc-price">₹0</span>
                <span class="lp-pc-mo">/ month</span>
              </div>
              <p class="lp-pc-desc">Everything you need to start delivering professional work.</p>
            </div>
            <ul class="lp-pc-feats">
              <li class="lp-pf ok">Unlimited projects &amp; revisions</li>
              <li class="lp-pf ok">Client review rooms</li>
              <li class="lp-pf ok">Frame comments, sketches &amp; voice notes</li>
              <li class="lp-pf ok">Secure escrow payment &amp; delivery</li>
              <li class="lp-pf ok">Version control</li>
            </ul>
            <a routerLink="/login" [queryParams]="{ mode: 'register' }" class="btn lp-pc-cta outline">
              Get started free
            </a>
          </div>

          <!-- PRO -->
          <div class="lp-pc pro">
            <div class="lp-pc-glow" aria-hidden="true"></div>
            <div class="lp-pc-top">
              <span class="lp-pc-badge pro">Pro</span>
              <div class="lp-pc-price-row">
                <span class="lp-pc-price">₹399</span>
                <span class="lp-pc-mo">/ month</span>
              </div>
              <p class="lp-pc-desc">For editors who want to keep every rupee they earn.</p>
            </div>
            <ul class="lp-pc-feats">
              <li class="lp-pf ok">Everything in Free</li>
              <li class="lp-pf highlight">Zero platform fee on payments</li>
              <li class="lp-pf ok">Priority support</li>
              <li class="lp-pf ok">Custom delivery branding <span class="lp-soon">soon</span></li>
              <li class="lp-pf ok">Advanced analytics <span class="lp-soon">soon</span></li>
            </ul>
            <a routerLink="/login" [queryParams]="{ mode: 'register' }" class="btn primary lp-pc-cta">
              Start with Pro
            </a>
            <p class="lp-pc-note">Cancel anytime · No lock-in</p>
          </div>

        </div>

        <p class="lp-price-footnote reveal-up">
          All plans include Razorpay-secured escrow. Clients pay exactly what you quote — fee details are in your dashboard only.
        </p>

      </section>

      <!-- 8. CLOSING CTA + FOOTER -->
      <section class="lp-section" style="padding-top:1.5rem;" #revealEl>
        <div class="lp-closing reveal-up">
          <div style="max-width:600px; margin:0 auto;">
            <h2 style="font-size:clamp(1.75rem, 3.2vw, 2.5rem); margin-bottom:0.75rem;">
              Better reviews for clients. Faster delivery for studios.
            </h2>
            <p style="color:var(--text-2); font-size:1rem; line-height:1.6; margin-bottom:1.6rem;">
              Launch your shared workspace in seconds and bring every edit from first cut to final publish cleanly.
            </p>
            <div class="lp-cta-row" style="justify-content:center; margin-bottom:0;">
              @if (auth.isLoggedIn) {
                <a class="btn primary lp-btn-lg" [routerLink]="auth.role === 'ADMIN' ? '/admin' : '/projects'">
                  Go to Workspace
                </a>
              } @else {
                <a class="btn primary lp-btn-lg" routerLink="/login" [queryParams]="{ mode: 'register' }">
                  Create Free Workspace
                </a>
                <a class="btn lp-btn-lg" routerLink="/login">Sign in</a>
              }
            </div>
          </div>
        </div>
      </section>

      <footer class="lp-footer">
        <div>Framora • Video Review &amp; Verified Delivery</div>
        <div style="display:flex; gap:1.25rem;">
          <a routerLink="/login" style="color:inherit;">Sign in</a>
          <a routerLink="/login" [queryParams]="{ mode: 'register' }" style="color:inherit;">Get started</a>
        </div>
      </footer>
    </div>
  `,
})
export class LandingPageComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  ngOnInit(): void {
    if (this.auth.isLoggedIn) {
      this.router.navigate([this.auth.role === 'ADMIN' ? '/admin' : '/projects'], { replaceUrl: true });
    }
  }

  @ViewChild('manifestoEl') manifestoEl?: ElementRef<HTMLElement>;
  @ViewChildren('revealEl') revealEls?: QueryList<ElementRef<HTMLElement>>;
  @ViewChildren('storyEl') storyEls?: QueryList<ElementRef<HTMLElement>>;

  reviewInput = '';
  readonly voiceBars = [9, 17, 21, 13, 19, 15, 22, 11, 16];

  heroParallax = 'translate3d(0, 0px, 0)';
  railTransform = 'translateX(0%)';
  activeStory = 1;
  manifestoLitCount = 0;

  readonly manifestoWords: ScrubWord[] = [
    { text: 'Great' },
    { text: 'edits' },
    { text: 'deserve' },
    { text: 'effortless', highlight: 'hl-blue' },
    { text: 'feedback,', highlight: 'hl-blue' },
    { text: 'clear', highlight: 'hl-gold' },
    { text: 'approvals,', highlight: 'hl-gold' },
    { text: 'and' },
    { text: 'verified', highlight: 'hl-red' },
    { text: 'delivery', highlight: 'hl-red' },
    { text: 'built' },
    { text: 'for' },
    { text: 'both' },
    { text: 'sides.' },
  ];

  readonly storySteps: StoryStep[] = [
    {
      id: 1,
      tag: '01 • Share Preview',
      title: 'Fast browser previews',
      desc: 'Upload once to generate an instant review stream for clients while keeping clean originals organized for release.',
      colorClass: '',
    },
    {
      id: 2,
      tag: '02 • Visual Notes',
      title: 'Point, draw, or speak',
      desc: 'Clients show what they envision right over any frame with sketches and voice notes — zero guesswork.',
      colorClass: 's2',
    },
    {
      id: 3,
      tag: '03 • Revisions',
      title: 'Flexible revision history',
      desc: 'Track every change side by side — whether your agreement covers set rounds or unlimited revisions — until sign-off.',
      colorClass: 's3',
    },
    {
      id: 4,
      tag: '04 • Final Release',
      title: 'Five ready-to-publish sizes',
      desc: 'Once approved and settled cleanly in the same room, all five clean delivery formats unlock right away.',
      colorClass: '',
    },
  ];

  private readonly marqueeItems = [
    'Built for Clients & Editors',
    'Direct Browser Review',
    'On-Frame Drawing',
    'Voice Feedback Included',
    'Supports Unlimited Revisions',
    'Verified Final Release',
    'Five Ready Export Formats',
  ];
  readonly marqueeLoop = [...this.marqueeItems, ...this.marqueeItems];

  private readonly beats: HeroBeat[] = [
    {
      timeLabel: '0:08',
      author: 'Maya (Client)',
      tag: 'Scene Note',
      note: 'Open wider on the product entrance so the reveal lands cleaner.',
      showVoice: true,
      unlocked: false,
      accent: 'red',
    },
    {
      timeLabel: '0:19',
      author: 'Jordan (Editor)',
      tag: 'Cut 02 Updated',
      note: 'Extended the opening shot and balanced color across Scene 2.',
      showVoice: false,
      unlocked: false,
      accent: 'gold',
    },
    {
      timeLabel: '0:32',
      author: 'Final Release',
      tag: 'Ready',
      note: 'Approved & settled — all five clean formats ready to publish.',
      showVoice: false,
      unlocked: true,
      accent: 'blue',
    },
  ];
  private beatIndex = 0;
  currentBeat: HeroBeat = this.beats[0];

  stats: StatCounter[] = [
    {
      label: 'Client accounts needed',
      target: 0,
      detail: 'Clients open any review link straight in their browser with zero sign-up friction.',
      color: 'var(--brand)',
      current: 0,
    },
    {
      label: 'Shared workspace per project',
      target: 1,
      detail: 'Every cut, visual note, voice clip, and revision stays organized in one calm link.',
      color: 'var(--brand-2)',
      current: 0,
    },
    {
      label: 'Clean delivery sizes on release',
      target: 5,
      detail: 'Download Original, 4K, Desktop, Portrait, and Mobile exports once approved and paid.',
      color: 'var(--brand-3)',
      current: 0,
    },
  ];

  private beatTimer?: ReturnType<typeof setInterval>;
  private observer?: IntersectionObserver;
  private statsAnimated = false;

  ngAfterViewInit(): void {
    this.setupRevealObserver();
    this.onScroll();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.manifestoLitCount = this.manifestoWords.length;
    } else {
      this.beatTimer = setInterval(() => {
        this.beatIndex = (this.beatIndex + 1) % this.beats.length;
        this.currentBeat = this.beats[this.beatIndex];
      }, 4000);
    }
  }

  ngOnDestroy(): void {
    if (this.beatTimer) clearInterval(this.beatTimer);
    this.observer?.disconnect();
  }

  @HostListener('window:scroll')
  onScroll(): void {
    const y = window.scrollY;
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const globalProgress = Math.min(1, Math.max(0, y / maxScroll));

    // Hero parallax depth
    const shift = Math.min(36, y * 0.08);
    this.heroParallax = `translate3d(0, ${shift.toFixed(1)}px, 0)`;

    // Counter-scroll rail slide across stats
    this.railTransform = `translateX(${(globalProgress * 135).toFixed(1)}%)`;

    // Scroll-scrubbed kinetic word reveal
    const man = this.manifestoEl?.nativeElement;
    if (man) {
      const rect = man.getBoundingClientRect();
      const start = window.innerHeight * 0.85;
      const end = window.innerHeight * 0.25;
      const prog = Math.min(1, Math.max(0, (start - rect.top) / Math.max(1, start - end)));
      this.manifestoLitCount = Math.round(prog * this.manifestoWords.length);
    }

    // Sticky story step tracking
    const steps = this.storyEls?.toArray();
    if (steps && steps.length) {
      const mid = window.innerHeight * 0.45;
      let bestId = 1;
      let bestDist = Infinity;
      steps.forEach((ref, idx) => {
        const r = ref.nativeElement.getBoundingClientRect();
        const c = r.top + r.height / 2;
        const dist = Math.abs(c - mid);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = idx + 1;
        }
      });
      this.activeStory = bestId;
    }
  }

  openClientLink(): void {
    const raw = this.reviewInput.trim();
    if (!raw) return;
    const match = raw.match(/\/review\/([^/?#\s]+)/i);
    const token = match ? match[1] : raw.replace(/^\/+|\/+$/g, '');
    if (token) {
      this.router.navigate(['/review', token]);
    }
  }

  private setupRevealObserver(): void {
    const els = this.revealEls?.toArray().map((e) => e.nativeElement) ?? [];
    if (typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('revealed'));
      this.animateStats();
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            if (entry.target.querySelector('.lp-stats-band')) {
              this.animateStats();
            }
            this.observer?.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14 },
    );

    els.forEach((el) => this.observer?.observe(el));
  }

  private animateStats(): void {
    if (this.statsAnimated) return;
    this.statsAnimated = true;

    const start = performance.now();
    const duration = 850;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      this.stats = this.stats.map((s) => ({ ...s, current: Math.round(s.target * eased) }));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

import { Component, OnInit, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { parseApiError } from '../core/http';

@Component({
  selector: 'app-settings',
  imports: [DecimalPipe, FormsModule],
  template: `
    <main class="page settings-page">

      <div class="settings-header">
        <h1>Settings</h1>
        <p class="muted small-text">Manage your profile, plan, and payment details.</p>
      </div>

      <div class="settings-layout">

        <!-- LEFT: sidebar nav -->
        <nav class="settings-nav">
          <button type="button" [class.active]="tab==='profile'" (click)="tab='profile'">Profile</button>
          <button type="button" [class.active]="tab==='plan'" (click)="tab='plan'">Plan &amp; Billing</button>
          <button type="button" [class.active]="tab==='payouts'" (click)="tab='payouts'">Payouts</button>
        </nav>

        <!-- RIGHT: panels -->
        <div class="settings-panel">

          <!-- PROFILE -->
          @if (tab === 'profile') {
            <section class="sp-section">
              <h2 class="sp-title">Your profile</h2>
              <form class="stack" (ngSubmit)="saveProfile()" novalidate>
                <div class="field">
                  <label class="field-label" for="s-name">Full name</label>
                  <input id="s-name" name="name" [(ngModel)]="name" maxlength="100" placeholder="Your name" />
                </div>
                <div class="field">
                  <label class="field-label" for="s-email">Email</label>
                  <input id="s-email" name="email" type="email" [(ngModel)]="email" disabled class="disabled" />
                  <span class="field-hint">Email cannot be changed after registration.</span>
                </div>
                @if (profileMsg) { <div class="alert ok">{{ profileMsg }}</div> }
                @if (profileErr) { <div class="alert err">{{ profileErr }}</div> }
                <div>
                  <button class="btn primary" type="submit" [disabled]="profileBusy">
                    {{ profileBusy ? 'Saving...' : 'Save changes' }}
                  </button>
                </div>
              </form>
            </section>
          }

          <!-- PLAN -->
          @if (tab === 'plan') {
            <section class="sp-section">
              <h2 class="sp-title">Your plan</h2>

              <div class="plan-current">
                <div class="plan-cur-left">
                  <div class="plan-cur-name">
                    @if (plan === 'pro') {
                      <span class="pill ok">Pro</span>
                    } @else {
                      <span class="pill subtle">Free</span>
                    }
                    <span class="plan-cur-label">Current plan</span>
                  </div>
                  @if (plan === 'free') {
                    <p class="muted small-text" style="margin-top: 0.4rem;">
                      You're on the free plan. Framora takes a <strong>5% fee</strong> plus Razorpay's 2% on each payment.
                    </p>
                  } @else {
                    <p class="muted small-text" style="margin-top: 0.4rem;">
                      You're on Pro. <strong>0% Framora fee</strong> — only Razorpay's 2% is deducted.
                    </p>
                  }
                </div>
              </div>

              <!-- Fee breakdown visual -->
              <div class="fee-breakdown">
                <div class="fb-title">Fee breakdown on a ₹{{ sampleAmount.toLocaleString('en-IN') }} project</div>
                <div class="fb-slider-row">
                  <label class="field-label" for="sample-amt">Project amount (₹)</label>
                  <input id="sample-amt" type="range" min="500" max="50000" step="500"
                         [(ngModel)]="sampleAmount" name="sampleAmt" class="fb-slider" />
                  <span class="fb-amt-display">₹{{ sampleAmount.toLocaleString('en-IN') }}</span>
                </div>
                <div class="fb-rows">
                  <div class="fb-row">
                    <span>Client pays</span>
                    <span class="fb-val">₹{{ sampleAmount.toLocaleString('en-IN') }}</span>
                  </div>
                  <div class="fb-row cut">
                    <span>Framora fee ({{ plan === 'pro' ? '0' : '5' }}%)</span>
                    <span class="fb-val">−₹{{ framFee().toLocaleString('en-IN') }}</span>
                  </div>
                  <div class="fb-row cut">
                    <span>Razorpay processing (2%)</span>
                    <span class="fb-val">−₹{{ rzpFee().toLocaleString('en-IN') }}</span>
                  </div>
                  <div class="fb-row total">
                    <span>You receive</span>
                    <span class="fb-val">₹{{ youGet().toLocaleString('en-IN') }}</span>
                  </div>
                </div>
                @if (plan === 'free') {
                  <div class="fb-upgrade-hint">
                    On Pro, you'd receive <strong>₹{{ proYouGet().toLocaleString('en-IN') }}</strong> instead — saving
                    <strong class="brand">₹{{ (youGet() - proYouGet()) * -1 | number:'1.0-0' }}</strong> on this project alone.
                  </div>
                }
              </div>

              @if (plan === 'free') {
                <div class="plan-upgrade-card">
                  <div class="puc-left">
                    <div class="puc-title">Upgrade to Pro</div>
                    <div class="puc-price">₹399 <span class="puc-period">/ month</span></div>
                    <p class="muted small-text">Break-even at just ₹7,980/month in projects. After that, every project saves you money.</p>
                  </div>
                  <button class="btn primary" type="button" (click)="upgradePro()" [disabled]="planBusy">
                    {{ planBusy ? 'Please wait...' : 'Upgrade to Pro' }}
                  </button>
                </div>
                @if (planMsg) { <div class="alert ok" style="margin-top:1rem;">{{ planMsg }}</div> }
                @if (planErr) { <div class="alert err" style="margin-top:1rem;">{{ planErr }}</div> }
              } @else {
                <div class="plan-manage-row">
                  <p class="muted small-text">Need to cancel? You can downgrade to Free anytime.</p>
                  <button class="btn xs outline" type="button" (click)="downgradeFree()" [disabled]="planBusy">
                    {{ planBusy ? '...' : 'Cancel Pro' }}
                  </button>
                </div>
                @if (planMsg) { <div class="alert ok" style="margin-top:1rem;">{{ planMsg }}</div> }
              }
            </section>
          }

          <!-- PAYOUTS -->
          @if (tab === 'payouts') {
            <section class="sp-section">
              <h2 class="sp-title">Payout details</h2>
              <p class="muted small-text" style="margin-bottom:1.25rem;">
                Your earnings are held securely in Razorpay escrow after each client payment.
                Add your bank account below to receive settlements within 1–2 business days.
              </p>

              <form class="stack" (ngSubmit)="savePayouts()" novalidate>
                <div class="field">
                  <label class="field-label" for="s-upi">UPI ID</label>
                  <input id="s-upi" name="upi" [(ngModel)]="upiId" placeholder="yourname@ybl" maxlength="80" />
                  <span class="field-hint">Used to display your payment address to clients.</span>
                </div>
                <div class="field">
                  <label class="field-label" for="s-accname">Account holder name</label>
                  <input id="s-accname" name="accName" [(ngModel)]="accName" placeholder="As on your bank account" maxlength="120" />
                </div>
                <div class="field">
                  <label class="field-label" for="s-ifsc">IFSC code</label>
                  <input id="s-ifsc" name="ifsc" [(ngModel)]="ifsc" placeholder="SBIN0001234" maxlength="11" style="text-transform:uppercase;" />
                </div>
                <div class="field">
                  <label class="field-label" for="s-accno">Account number</label>
                  <input id="s-accno" name="accNo" [(ngModel)]="accNo" placeholder="Your bank account number" maxlength="20" />
                </div>
                <div class="payout-note">
                  <span class="pout-icon">🔐</span>
                  <span>Bank details are encrypted and shared only with Razorpay for settlement. Framora staff cannot see your account number.</span>
                </div>
                @if (payoutMsg) { <div class="alert ok">{{ payoutMsg }}</div> }
                @if (payoutErr) { <div class="alert err">{{ payoutErr }}</div> }
                <div>
                  <button class="btn primary" type="submit" [disabled]="payoutBusy">
                    {{ payoutBusy ? 'Saving...' : 'Save payout details' }}
                  </button>
                </div>
              </form>
            </section>
          }

        </div>
      </div>
    </main>
  `,
})
export class SettingsComponent implements OnInit {
  private auth = inject(AuthService);
  private api = inject(ApiService);

  tab: 'profile' | 'plan' | 'payouts' = 'profile';
  plan: 'free' | 'pro' = 'free';
  sampleAmount = 5000;

  // Profile
  name = '';
  email = '';
  profileBusy = false;
  profileMsg = '';
  profileErr = '';

  // Plan
  planBusy = false;
  planMsg = '';
  planErr = '';

  // Payouts
  upiId = '';
  accName = '';
  ifsc = '';
  accNo = '';
  payoutBusy = false;
  payoutMsg = '';
  payoutErr = '';

  ngOnInit(): void {
    const user = this.auth.user;
    if (user) {
      this.name = user.name ?? '';
      this.email = user.email ?? '';
    }
  }

  framFee(): number {
    const pct = this.plan === 'pro' ? 0 : 0.05;
    return Math.round(this.sampleAmount * pct);
  }

  rzpFee(): number {
    return Math.round(this.sampleAmount * 0.02);
  }

  youGet(): number {
    return this.sampleAmount - this.framFee() - this.rzpFee();
  }

  proYouGet(): number {
    return this.sampleAmount - Math.round(this.sampleAmount * 0.02);
  }

  saveProfile(): void {
    this.profileBusy = true;
    this.profileMsg = '';
    this.profileErr = '';
    // Demo: simulate save
    setTimeout(() => {
      this.profileBusy = false;
      this.profileMsg = 'Profile updated successfully.';
    }, 800);
  }

  upgradePro(): void {
    this.planBusy = true;
    this.planMsg = '';
    this.planErr = '';
    // Demo mode — in production this opens Razorpay subscription
    setTimeout(() => {
      this.planBusy = false;
      this.plan = 'pro';
      this.planMsg = 'Welcome to Pro! You now have 0% Framora fees.';
    }, 1200);
  }

  downgradeFree(): void {
    this.planBusy = true;
    setTimeout(() => {
      this.planBusy = false;
      this.plan = 'free';
      this.planMsg = 'Downgraded to Free. Standard fees apply from your next project.';
    }, 900);
  }

  savePayouts(): void {
    this.payoutBusy = true;
    this.payoutMsg = '';
    this.payoutErr = '';
    setTimeout(() => {
      this.payoutBusy = false;
      this.payoutMsg = 'Payout details saved. Settlements will be processed to your bank account.';
    }, 900);
  }
}

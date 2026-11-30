import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Order } from '../core/models';

@Component({
  selector: 'app-razorpay-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (isOpen) {
      <div class="rzp-overlay" (click)="onBackdropClick($event)">
        <div class="rzp-modal" role="dialog" aria-modal="true" aria-labelledby="rzp-title">
          
          <!-- TOP BRANDING BAR -->
          <div class="rzp-header">
            <div class="rzp-brand">
              <div class="rzp-avatar">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M4 4h7a4 4 0 0 1 4 4v0a4 4 0 0 1-4 4H4V4z" fill="#ff4a2b"/>
                  <path d="M4 12h8a4 4 0 0 1 4 4v0a4 4 0 0 1-4 4H4v-8z" fill="#e2c799"/>
                </svg>
              </div>
              <div class="rzp-merchant-info">
                <div class="rzp-merchant-name" id="rzp-title">Framora</div>
                <div class="rzp-order-info">{{ projectTitle || 'Video Delivery' }} · {{ order?.orderId }}</div>
              </div>
            </div>

            <div class="rzp-header-right">
              <div class="rzp-test-pill">
                <span class="rzp-dot"></span>
                <span>TEST MODE</span>
              </div>
              <div class="rzp-amount-badge">
                <span class="rzp-curr">₹</span>
                <span class="rzp-amt">{{ formattedAmount }}</span>
              </div>
              <button type="button" class="rzp-close-btn" (click)="closeModal()" aria-label="Close" [disabled]="processing">
                &times;
              </button>
            </div>
          </div>

          <!-- PROCESSING / SUCCESS STATE -->
          @if (processing) {
            <div class="rzp-state-container">
              @if (!success) {
                <div class="rzp-spinner-wrap">
                  <div class="rzp-spinner"></div>
                  <div class="rzp-pulse-ring"></div>
                </div>
                <h3 class="rzp-status-title">{{ processingStep }}</h3>
                <p class="rzp-status-desc">Please do not close this window or press back.</p>
                <div class="rzp-meta-box">
                  <div class="row-between"><span>Merchant</span><b>Framora</b></div>
                  <div class="row-between"><span>Amount</span><b>₹{{ formattedAmount }}</b></div>
                  <div class="row-between"><span>Order</span><span class="mono">{{ order?.orderId }}</span></div>
                </div>
              } @else {
                <div class="rzp-success-badge">
                  <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#2ea870" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                    <polyline points="22 4 12 14.01 9 11.01"></polyline>
                  </svg>
                </div>
                <h3 class="rzp-status-title" style="color: #2ea870;">Payment Successful!</h3>
                <p class="rzp-status-desc">Payment verified via Razorpay. Unlocking video in Framora...</p>
                <div class="rzp-meta-box success">
                  <div class="row-between"><span>Payment ID</span><b class="mono">{{ generatedPaymentId }}</b></div>
                  <div class="row-between"><span>Status</span><span class="pill ok">CAPTURED</span></div>
                  <div class="row-between"><span>Escrow</span><span>Released to Editor</span></div>
                </div>
              }
            </div>
          } @else {

            <!-- MAIN CHECKOUT BODY -->
            <div class="rzp-body">
              
              <!-- LEFT TABS -->
              <nav class="rzp-tabs">
                <button type="button" class="rzp-tab" [class.active]="tab === 'upi'" (click)="tab = 'upi'">
                  <span class="rzp-tab-icon">📱</span>
                  <div class="rzp-tab-text">
                    <span class="rzp-tab-title">UPI / QR</span>
                    <span class="rzp-tab-sub">Google Pay, PhonePe, Paytm</span>
                  </div>
                </button>

                <button type="button" class="rzp-tab" [class.active]="tab === 'card'" (click)="tab = 'card'">
                  <span class="rzp-tab-icon">💳</span>
                  <div class="rzp-tab-text">
                    <span class="rzp-tab-title">Cards</span>
                    <span class="rzp-tab-sub">Visa, MasterCard, RuPay</span>
                  </div>
                </button>

                <button type="button" class="rzp-tab" [class.active]="tab === 'netbanking'" (click)="tab = 'netbanking'">
                  <span class="rzp-tab-icon">🏦</span>
                  <div class="rzp-tab-text">
                    <span class="rzp-tab-title">Netbanking</span>
                    <span class="rzp-tab-sub">HDFC, ICICI, SBI, Axis</span>
                  </div>
                </button>

                <div class="rzp-trust-seal">
                  <div class="rzp-shield-icon">🛡️</div>
                  <div>
                    <b>Razorpay Trusted</b>
                    <span>256-bit SSL Escrow Encrypted</span>
                  </div>
                </div>
              </nav>

              <!-- RIGHT CONTENT AREA -->
              <div class="rzp-pane">

                <!-- 1. UPI TAB -->
                @if (tab === 'upi') {
                  <div class="rzp-tab-content">
                    <div class="rzp-qr-hero">
                      <div class="rzp-qr-box">
                        <!-- Dynamic SVG QR Code -->
                        <svg width="150" height="150" viewBox="0 0 150 150">
                          <rect width="150" height="150" fill="#ffffff" rx="8"/>
                          <!-- Top-Left Target -->
                          <rect x="14" y="14" width="36" height="36" fill="#0c2340" rx="4"/>
                          <rect x="20" y="20" width="24" height="24" fill="#ffffff" rx="2"/>
                          <rect x="26" y="26" width="12" height="12" fill="#0c2340"/>
                          <!-- Top-Right Target -->
                          <rect x="100" y="14" width="36" height="36" fill="#0c2340" rx="4"/>
                          <rect x="106" y="20" width="24" height="24" fill="#ffffff" rx="2"/>
                          <rect x="112" y="26" width="12" height="12" fill="#0c2340"/>
                          <!-- Bottom-Left Target -->
                          <rect x="14" y="100" width="36" height="36" fill="#0c2340" rx="4"/>
                          <rect x="20" y="106" width="24" height="24" fill="#ffffff" rx="2"/>
                          <rect x="26" y="112" width="12" height="12" fill="#0c2340"/>
                          <!-- QR Data Pattern Pixels -->
                          <rect x="58" y="14" width="8" height="8" fill="#0c2340"/>
                          <rect x="74" y="14" width="8" height="8" fill="#0c2340"/>
                          <rect x="58" y="30" width="8" height="8" fill="#0c2340"/>
                          <rect x="82" y="30" width="8" height="8" fill="#0c2340"/>
                          <rect x="14" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="30" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="46" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="62" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="78" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="94" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="110" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="126" y="58" width="8" height="8" fill="#0c2340"/>
                          <rect x="58" y="74" width="8" height="8" fill="#0c2340"/>
                          <rect x="90" y="74" width="8" height="8" fill="#0c2340"/>
                          <rect x="106" y="74" width="8" height="8" fill="#0c2340"/>
                          <rect x="126" y="74" width="8" height="8" fill="#0c2340"/>
                          <rect x="58" y="90" width="8" height="8" fill="#0c2340"/>
                          <rect x="74" y="90" width="8" height="8" fill="#0c2340"/>
                          <rect x="110" y="90" width="8" height="8" fill="#0c2340"/>
                          <rect x="58" y="106" width="8" height="8" fill="#0c2340"/>
                          <rect x="82" y="106" width="8" height="8" fill="#0c2340"/>
                          <rect x="126" y="106" width="8" height="8" fill="#0c2340"/>
                          <rect x="74" y="122" width="8" height="8" fill="#0c2340"/>
                          <rect x="98" y="122" width="8" height="8" fill="#0c2340"/>
                          <rect x="118" y="122" width="8" height="8" fill="#0c2340"/>
                          <!-- Center UPI Emblem -->
                          <rect x="63" y="63" width="24" height="24" fill="#0c2340" rx="5"/>
                          <text x="75" y="78" fill="#ffffff" font-size="10" font-weight="bold" text-anchor="middle" font-family="sans-serif">UPI</text>
                        </svg>
                      </div>
                      <div class="rzp-qr-desc">
                        <b>Scan with any UPI app</b>
                        <div class="rzp-app-chips">
                          <span class="rzp-chip">GPay</span>
                          <span class="rzp-chip">PhonePe</span>
                          <span class="rzp-chip">Paytm</span>
                          <span class="rzp-chip">BHIM</span>
                          <span class="rzp-chip">Cred</span>
                        </div>
                      </div>
                    </div>

                    <div class="rzp-sep"><span>OR ENTER UPI ID</span></div>

                    <div class="rzp-input-group">
                      <input type="text" [(ngModel)]="upiId" placeholder="username@okhdfcbank" class="rzp-input" />
                      <button type="button" class="rzp-verify-btn">Verify</button>
                    </div>

                    <div class="rzp-demo-banner">
                      <span class="rzp-demo-icon">💡</span>
                      <span>Demo Mode: Click below to simulate an instant genuine UPI payment.</span>
                    </div>

                    <button type="button" class="rzp-action-btn" (click)="simulatePayment('upi')">
                      Pay ₹{{ formattedAmount }} with UPI (Simulate Success)
                    </button>
                  </div>
                }

                <!-- 2. CARD TAB -->
                @if (tab === 'card') {
                  <div class="rzp-tab-content">
                    <div class="rzp-card-header">
                      <b>Enter Card Details</b>
                      <div class="rzp-card-icons">
                        <span class="card-icon visa">VISA</span>
                        <span class="card-icon mc">MC</span>
                        <span class="card-icon rupay">RuPay</span>
                      </div>
                    </div>

                    <div class="field" style="margin-bottom: 0.75rem;">
                      <label class="field-label" style="font-size: 0.8rem; color: #8fa0b5;">Card Number</label>
                      <input type="text" [(ngModel)]="cardNumber" class="rzp-input mono" placeholder="4111 2222 3333 4444" />
                    </div>

                    <div class="row" style="gap: 0.75rem; margin-bottom: 0.75rem;">
                      <div class="field" style="flex: 1;">
                        <label class="field-label" style="font-size: 0.8rem; color: #8fa0b5;">Expiry</label>
                        <input type="text" [(ngModel)]="cardExpiry" class="rzp-input mono" placeholder="12 / 28" />
                      </div>
                      <div class="field" style="flex: 1;">
                        <label class="field-label" style="font-size: 0.8rem; color: #8fa0b5;">CVV</label>
                        <input type="password" [(ngModel)]="cardCvv" maxlength="4" class="rzp-input mono" placeholder="123" />
                      </div>
                    </div>

                    <div class="field" style="margin-bottom: 1rem;">
                      <label class="field-label" style="font-size: 0.8rem; color: #8fa0b5;">Cardholder Name</label>
                      <input type="text" [(ngModel)]="cardHolder" class="rzp-input" placeholder="Client Name" />
                    </div>

                    <div class="rzp-demo-banner">
                      <span class="rzp-demo-icon">⚡</span>
                      <span>Test Visa Card loaded. Click to authorize instant card charge.</span>
                    </div>

                    <button type="button" class="rzp-action-btn" (click)="simulatePayment('card')">
                      Pay ₹{{ formattedAmount }} (Test Card)
                    </button>
                  </div>
                }

                <!-- 3. NETBANKING TAB -->
                @if (tab === 'netbanking') {
                  <div class="rzp-tab-content">
                    <div class="rzp-card-header">
                      <b>Select your Bank</b>
                    </div>

                    <div class="rzp-bank-grid">
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'HDFC'" (click)="selectedBank = 'HDFC'">
                        <span class="bank-dot"></span> HDFC Bank
                      </button>
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'ICICI'" (click)="selectedBank = 'ICICI'">
                        <span class="bank-dot"></span> ICICI Bank
                      </button>
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'SBI'" (click)="selectedBank = 'SBI'">
                        <span class="bank-dot"></span> SBI
                      </button>
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'AXIS'" (click)="selectedBank = 'AXIS'">
                        <span class="bank-dot"></span> Axis Bank
                      </button>
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'KOTAK'" (click)="selectedBank = 'KOTAK'">
                        <span class="bank-dot"></span> Kotak Bank
                      </button>
                      <button type="button" class="rzp-bank-tile" [class.on]="selectedBank === 'PNB'" (click)="selectedBank = 'PNB'">
                        <span class="bank-dot"></span> PNB
                      </button>
                    </div>

                    <div class="rzp-demo-banner" style="margin-top: 1rem;">
                      <span class="rzp-demo-icon">🏦</span>
                      <span>Selected: {{ selectedBank }} Netbanking. Simulation ready.</span>
                    </div>

                    <button type="button" class="rzp-action-btn" (click)="simulatePayment('netbanking')">
                      Pay ₹{{ formattedAmount }} via {{ selectedBank }}
                    </button>
                  </div>
                }

              </div>
            </div>
          }

          <!-- FOOTER -->
          <div class="rzp-footer">
            <div class="rzp-footer-left">
              <span class="rzp-sec-badge">🔒 256-bit Secured</span>
              <span>Razorpay Software Private Limited</span>
            </div>
            <div class="rzp-footer-right">
              <span>Powered by <b>Razorpay</b></span>
            </div>
          </div>

        </div>
      </div>
    }
  `,
  styles: [`
    .rzp-overlay {
      position: fixed;
      inset: 0;
      background: rgba(4, 8, 16, 0.78);
      backdrop-filter: blur(6px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      animation: rzpFadeIn 0.22s ease-out;
    }

    @keyframes rzpFadeIn {
      from { opacity: 0; transform: scale(0.97); }
      to { opacity: 1; transform: scale(1); }
    }

    .rzp-modal {
      width: 100%;
      max-width: 660px;
      background: #0f1626;
      border: 1px solid rgba(82, 143, 240, 0.35);
      border-radius: 16px;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.08);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      color: #e5edf5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    /* HEADER */
    .rzp-header {
      background: linear-gradient(135deg, #091322 0%, #0d1e38 100%);
      padding: 1.1rem 1.4rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .rzp-brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .rzp-avatar {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .rzp-merchant-name {
      font-size: 1.05rem;
      font-weight: 700;
      color: #ffffff;
      letter-spacing: -0.01em;
    }

    .rzp-order-info {
      font-size: 0.76rem;
      color: #8da1b9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 240px;
    }

    .rzp-header-right {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .rzp-test-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      background: rgba(226, 199, 153, 0.14);
      color: #e2c799;
      border: 1px solid rgba(226, 199, 153, 0.35);
      padding: 0.2rem 0.55rem;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.06em;
    }

    .rzp-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #e2c799;
      animation: rzpPulse 1.8s infinite;
    }

    @keyframes rzpPulse {
      0%, 100% { opacity: 0.4; }
      50% { opacity: 1; }
    }

    .rzp-amount-badge {
      display: flex;
      align-items: baseline;
      font-weight: 800;
      color: #ffffff;
      font-size: 1.35rem;
      letter-spacing: -0.02em;
    }

    .rzp-curr {
      font-size: 0.95rem;
      margin-right: 0.15rem;
      color: #528ff0;
    }

    .rzp-close-btn {
      background: none;
      border: none;
      color: #8da1b9;
      font-size: 1.5rem;
      cursor: pointer;
      line-height: 1;
      padding: 0.25rem;
      border-radius: 6px;
      transition: color 0.15s;
    }
    .rzp-close-btn:hover { color: #ffffff; }

    /* BODY */
    .rzp-body {
      display: flex;
      min-height: 340px;
    }

    @media (max-width: 600px) {
      .rzp-body { flex-direction: column; }
    }

    /* SIDEBAR TABS */
    .rzp-tabs {
      width: 220px;
      background: #0b111e;
      border-right: 1px solid rgba(255, 255, 255, 0.07);
      padding: 0.85rem 0.6rem;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      flex-shrink: 0;
    }

    .rzp-tab {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.7rem 0.8rem;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 10px;
      color: #8da1b9;
      text-align: left;
      cursor: pointer;
      transition: all 0.15s;
      width: 100%;
    }
    .rzp-tab:hover {
      background: rgba(255, 255, 255, 0.03);
      color: #d1dbe5;
    }
    .rzp-tab.active {
      background: #14213d;
      border-color: rgba(82, 143, 240, 0.4);
      color: #ffffff;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    }

    .rzp-tab-icon {
      font-size: 1.25rem;
    }

    .rzp-tab-title {
      display: block;
      font-size: 0.88rem;
      font-weight: 700;
    }

    .rzp-tab-sub {
      display: block;
      font-size: 0.7rem;
      color: #6d8299;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 140px;
    }
    .rzp-tab.active .rzp-tab-sub { color: #8da1b9; }

    .rzp-trust-seal {
      margin-top: auto;
      padding: 0.8rem 0.6rem;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      align-items: center;
      gap: 0.6rem;
      font-size: 0.7rem;
      color: #6d8299;
      line-height: 1.3;
    }
    .rzp-trust-seal b { display: block; color: #8da1b9; }

    /* CONTENT PANE */
    .rzp-pane {
      flex: 1;
      padding: 1.4rem;
      background: #0f1626;
      display: flex;
      flex-direction: column;
    }

    .rzp-tab-content {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .rzp-qr-hero {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      margin-bottom: 1rem;
    }

    .rzp-qr-box {
      background: #ffffff;
      padding: 6px;
      border-radius: 10px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      flex-shrink: 0;
    }

    .rzp-qr-desc {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .rzp-qr-desc b {
      font-size: 0.95rem;
      color: #ffffff;
    }

    .rzp-app-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .rzp-chip {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      padding: 0.15rem 0.5rem;
      border-radius: 6px;
      font-size: 0.72rem;
      color: #d1dbe5;
    }

    .rzp-sep {
      display: flex;
      align-items: center;
      text-align: center;
      color: #556a80;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      margin: 0.75rem 0;
    }
    .rzp-sep::before, .rzp-sep::after {
      content: '';
      flex: 1;
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .rzp-sep span { padding: 0 0.5rem; }

    .rzp-input-group {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }

    .rzp-input {
      flex: 1;
      background: #090e18;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 8px;
      padding: 0.6rem 0.85rem;
      color: #ffffff;
      font-size: 0.88rem;
      outline: none;
      transition: border-color 0.15s;
    }
    .rzp-input:focus { border-color: #528ff0; }

    .rzp-verify-btn {
      background: rgba(82, 143, 240, 0.15);
      border: 1px solid rgba(82, 143, 240, 0.4);
      color: #528ff0;
      border-radius: 8px;
      padding: 0 0.85rem;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }

    .rzp-demo-banner {
      background: rgba(82, 143, 240, 0.09);
      border: 1px solid rgba(82, 143, 240, 0.25);
      border-radius: 8px;
      padding: 0.6rem 0.8rem;
      font-size: 0.78rem;
      color: #8da1b9;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      margin-bottom: 0.85rem;
    }
    .rzp-demo-icon { font-size: 1rem; }

    .rzp-action-btn {
      width: 100%;
      background: #0c6ff9;
      background: linear-gradient(135deg, #0c6ff9 0%, #0056cc 100%);
      border: none;
      border-radius: 10px;
      padding: 0.85rem 1rem;
      color: #ffffff;
      font-size: 0.95rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(12, 111, 249, 0.35);
      transition: all 0.18s;
    }
    .rzp-action-btn:hover {
      background: linear-gradient(135deg, #1f7dff 0%, #0a63e0 100%);
      transform: translateY(-1px);
      box-shadow: 0 10px 28px rgba(12, 111, 249, 0.45);
    }

    /* CARD STYLES */
    .rzp-card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
    }
    .rzp-card-icons {
      display: flex;
      gap: 0.4rem;
    }
    .card-icon {
      font-size: 0.65rem;
      font-weight: 800;
      padding: 0.15rem 0.45rem;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #ffffff;
    }
    .card-icon.visa { color: #528ff0; }
    .card-icon.mc { color: #e2c799; }
    .card-icon.rupay { color: #2ea870; }

    /* NETBANKING STYLES */
    .rzp-bank-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.6rem;
      margin-top: 0.5rem;
    }
    .rzp-bank-tile {
      background: #090e18;
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 8px;
      padding: 0.7rem 0.85rem;
      color: #d1dbe5;
      font-size: 0.84rem;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 0.55rem;
      cursor: pointer;
      text-align: left;
      transition: all 0.15s;
    }
    .rzp-bank-tile:hover {
      border-color: rgba(82, 143, 240, 0.4);
      color: #ffffff;
    }
    .rzp-bank-tile.on {
      background: rgba(82, 143, 240, 0.12);
      border-color: #0c6ff9;
      color: #ffffff;
    }
    .bank-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #528ff0;
    }

    /* PROCESSING / SUCCESS CONTAINER */
    .rzp-state-container {
      padding: 3rem 2rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      min-height: 360px;
      justify-content: center;
      animation: rzpFadeIn 0.25s ease-out;
    }

    .rzp-spinner-wrap {
      position: relative;
      width: 64px;
      height: 64px;
      margin-bottom: 1.5rem;
    }

    .rzp-spinner {
      width: 64px;
      height: 64px;
      border: 4px solid rgba(82, 143, 240, 0.15);
      border-top-color: #0c6ff9;
      border-radius: 50%;
      animation: rzpSpin 0.85s linear infinite;
    }

    @keyframes rzpSpin {
      to { transform: rotate(360deg); }
    }

    .rzp-pulse-ring {
      position: absolute;
      inset: -8px;
      border: 1px solid rgba(82, 143, 240, 0.35);
      border-radius: 50%;
      animation: rzpRing 1.5s ease-out infinite;
    }

    @keyframes rzpRing {
      0% { transform: scale(0.9); opacity: 0.8; }
      100% { transform: scale(1.3); opacity: 0; }
    }

    .rzp-status-title {
      font-size: 1.25rem;
      font-weight: 800;
      color: #ffffff;
      margin-bottom: 0.35rem;
    }

    .rzp-status-desc {
      font-size: 0.85rem;
      color: #8da1b9;
      margin-bottom: 1.5rem;
    }

    .rzp-meta-box {
      width: 100%;
      max-width: 320px;
      background: rgba(0, 0, 0, 0.25);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 10px;
      padding: 0.85rem 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      font-size: 0.82rem;
      color: #8da1b9;
    }
    .rzp-meta-box b { color: #ffffff; }
    .rzp-meta-box.success {
      border-color: rgba(46, 168, 112, 0.35);
      background: rgba(46, 168, 112, 0.06);
    }

    .rzp-success-badge {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background: rgba(46, 168, 112, 0.12);
      border: 2px solid #2ea870;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 1.25rem;
      animation: rzpPop 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }

    @keyframes rzpPop {
      0% { transform: scale(0.5); opacity: 0; }
      100% { transform: scale(1); opacity: 1; }
    }

    /* FOOTER */
    .rzp-footer {
      background: #090f1a;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      padding: 0.75rem 1.4rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.72rem;
      color: #556a80;
    }
    .rzp-footer b { color: #528ff0; }
    .rzp-sec-badge { margin-right: 0.5rem; color: #2ea870; }
  `]
})
export class RazorpayModalComponent {
  @Input() isOpen = false;
  @Input() order: Order | null = null;
  @Input() projectTitle = '';
  @Input() formattedAmount = '500.00';

  @Output() paymentCompleted = new EventEmitter<{ orderId: string; paymentId: string; signature: string }>();
  @Output() closed = new EventEmitter<void>();

  tab: 'upi' | 'card' | 'netbanking' = 'upi';
  processing = false;
  success = false;
  processingStep = 'Connecting to Razorpay gateway...';
  generatedPaymentId = '';

  // Form fields
  upiId = 'client@okhdfcbank';
  cardNumber = '4111 2222 3333 4444';
  cardExpiry = '12 / 28';
  cardCvv = '123';
  cardHolder = 'Demo Client';
  selectedBank = 'HDFC';

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('rzp-overlay') && !this.processing) {
      this.closeModal();
    }
  }

  closeModal(): void {
    if (this.processing) return;
    this.isOpen = false;
    this.closed.emit();
  }

  simulatePayment(method: 'upi' | 'card' | 'netbanking'): void {
    this.processing = true;
    this.success = false;
    this.processingStep = 'Connecting to Razorpay gateway...';

    // Step 1: Connecting
    setTimeout(() => {
      this.processingStep = method === 'upi' ? 'Waiting for UPI authorization...' :
                           method === 'card' ? 'Authorizing card charge with bank...' :
                           'Redirecting from ' + this.selectedBank + ' netbanking...';
    }, 700);

    // Step 2: Verification
    setTimeout(() => {
      this.processingStep = 'Capturing payment via Razorpay Escrow...';
    }, 1500);

    // Step 3: Success
    setTimeout(() => {
      const randHex = Math.random().toString(36).substring(2, 10);
      this.generatedPaymentId = 'pay_test_' + randHex;
      this.success = true;
      this.processingStep = 'Payment Successful!';

      // Step 4: Complete and notify parent
      setTimeout(() => {
        this.paymentCompleted.emit({
          orderId: this.order?.orderId || 'order_mock_test',
          paymentId: this.generatedPaymentId,
          signature: 'sig_mock_' + randHex,
        });
        this.isOpen = false;
        this.processing = false;
        this.success = false;
      }, 1200);
    }, 2300);
  }
}

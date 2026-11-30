import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-pricing',
  imports: [RouterLink],
  template: `
    <main class="pricing-page">

      <!-- Hero -->
      <section class="pricing-hero">
        <div class="pricing-eyebrow">Simple, transparent pricing</div>
        <h1 class="pricing-h1">Keep more of what you earn.</h1>
        <p class="pricing-sub">
          Framora handles escrow, delivery, and client protection — so you stay focused on the edit.
          Start free, upgrade when it makes sense.
        </p>
      </section>

      <!-- Cards -->
      <section class="pricing-cards">

        <!-- FREE -->
        <div class="pricing-card">
          <div class="pc-top">
            <div class="pc-badge free">Free</div>
            <div class="pc-price-row">
              <span class="pc-price">₹0</span>
              <span class="pc-period">/ month</span>
            </div>
            <p class="pc-desc">Perfect to get started. No credit card needed. All core tools included.</p>
          </div>

          <ul class="pc-features">
            <li class="pc-feat ok">Unlimited projects &amp; clients</li>
            <li class="pc-feat ok">Client review rooms</li>
            <li class="pc-feat ok">Frame-accurate comments</li>
            <li class="pc-feat ok">Version control</li>
            <li class="pc-feat ok">Secure video delivery</li>
            <li class="pc-feat ok">Razorpay escrow protection</li>
            <li class="pc-feat muted">
              <span class="pc-cut-label">5% platform fee</span>
              <span class="pc-cut-note">on each payment received</span>
            </li>
            <li class="pc-feat muted">
              <span class="pc-cut-label">+2% Razorpay processing</span>
              <span class="pc-cut-note">unavoidable payment gateway fee</span>
            </li>
          </ul>

          <div class="pc-example">
            <div class="pc-ex-title">Example: ₹5,000 project</div>
            <div class="pc-ex-row"><span>Client pays</span><span>₹5,000</span></div>
            <div class="pc-ex-row cut"><span>Framora fee (5%)</span><span>−₹250</span></div>
            <div class="pc-ex-row cut"><span>Razorpay (2%)</span><span>−₹100</span></div>
            <div class="pc-ex-row total"><span>You receive</span><span>₹4,650</span></div>
          </div>

          <a routerLink="/login" [queryParams]="{mode:'register'}" class="btn pc-cta outline">Start for free</a>
        </div>

        <!-- PRO -->
        <div class="pricing-card pro">
          <div class="pc-shine"></div>
          <div class="pc-top">
            <div class="pc-badge pro">Pro</div>
            <div class="pc-price-row">
              <span class="pc-price">₹399</span>
              <span class="pc-period">/ month</span>
            </div>
            <p class="pc-desc">For editors doing consistent work. The subscription pays for itself fast.</p>
          </div>

          <ul class="pc-features">
            <li class="pc-feat ok">Everything in Free</li>
            <li class="pc-feat ok">Priority support</li>
            <li class="pc-feat ok">Custom branding on delivery page <span class="pc-soon">soon</span></li>
            <li class="pc-feat ok">Advanced analytics <span class="pc-soon">soon</span></li>
            <li class="pc-feat highlight">
              <span>0% Framora platform fee</span>
            </li>
            <li class="pc-feat muted">
              <span class="pc-cut-label">+2% Razorpay only</span>
              <span class="pc-cut-note">the only unavoidable cost</span>
            </li>
          </ul>

          <div class="pc-example">
            <div class="pc-ex-title">Example: ₹5,000 project</div>
            <div class="pc-ex-row"><span>Client pays</span><span>₹5,000</span></div>
            <div class="pc-ex-row cut"><span>Framora fee</span><span>₹0</span></div>
            <div class="pc-ex-row cut"><span>Razorpay (2%)</span><span>−₹100</span></div>
            <div class="pc-ex-row total"><span>You receive</span><span>₹4,900</span></div>
            <div class="pc-break-even">Break-even: just ₹5,700/mo in projects</div>
          </div>

          <a routerLink="/login" [queryParams]="{mode:'register'}" class="btn pc-cta primary">Get Pro — ₹399/mo</a>
          <p class="pc-cta-note">Cancel anytime. No lock-in.</p>
        </div>

      </section>

      <!-- Fee transparency note -->
      <section class="pricing-note">
        <div class="pn-icon">🔒</div>
        <div>
          <strong>Why is there a Razorpay fee?</strong>
          <p>
            Razorpay is the payment gateway that powers our escrow — holding your client's money securely until you mark delivery complete.
            This protects both you and your client. Their 2% fee is the industry standard and goes directly to them, not Framora.
          </p>
        </div>
      </section>

      <!-- FAQ -->
      <section class="pricing-faq">
        <h2>Common questions</h2>
        <div class="faq-grid">
          <div class="faq-item">
            <div class="faq-q">Does the client see any fees?</div>
            <div class="faq-a">No. The client pays exactly what you quoted. Fee deductions are shown only in your editor dashboard.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">When do I get paid?</div>
            <div class="faq-a">As soon as the client completes payment, funds are held in escrow. Once you mark the delivery sent, the money settles to your bank within 1–2 business days.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">What if the client doesn't pay?</div>
            <div class="faq-a">The video remains watermarked and locked. The client cannot download the final file until payment is confirmed — your work is always protected.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Can I switch plans anytime?</div>
            <div class="faq-a">Yes. Upgrade to Pro or cancel back to Free at any time. No penalties, no questions asked.</div>
          </div>
        </div>
      </section>

    </main>
  `,
})
export class PricingPageComponent {}

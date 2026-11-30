import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { parseApiError } from '../core/http';
import {
  AdminStats, OverviewItem, PROJECT_STATUS_LABEL, Project, ProjectStatus, User, formatBytes, localTodayIso,
} from '../core/models';
import { WorkspaceComponent } from '../workspace/workspace';

// ---------------------------------------------------------------------------------------------- login / register

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="auth-shell">
      <section class="auth-card stack">
        <div class="stack-sm">
          <h1>{{ mode === 'login' ? 'Sign in to Framora' : 'Create editor account' }}</h1>
          <p class="muted small-text">Manage video cuts, client approvals, and final delivery.</p>
        </div>

        @if (expired) {
          <div class="alert warn">Your session expired. Sign in again to continue.</div>
        }

        <div class="segmented" role="tablist">
          <button type="button" role="tab" [class.on]="mode === 'login'" (click)="switchMode('login')">Sign in</button>
          <button type="button" role="tab" [class.on]="mode === 'register'" (click)="switchMode('register')">Create account</button>
        </div>

        <form class="stack" (ngSubmit)="submit()" novalidate>
          @if (mode === 'register') {
            <div class="field">
              <label class="field-label" for="auth-name">Full name</label>
              <input id="auth-name" name="name" [(ngModel)]="name" maxlength="100" autocomplete="name"
                     placeholder="Alex Rivera" [class.invalid]="!!fieldErrors['name']"
                     (input)="clearField('name')" />
              @if (fieldErrors['name']) { <span class="field-err">{{ fieldErrors['name'] }}</span> }
            </div>
          }

          <div class="field">
            <label class="field-label" for="auth-email">Email</label>
            <input id="auth-email" name="email" type="email" [(ngModel)]="email" autocomplete="email"
                   placeholder="you@studio.com" [class.invalid]="!!fieldErrors['email']"
                   (input)="clearField('email')" />
            @if (fieldErrors['email']) { <span class="field-err">{{ fieldErrors['email'] }}</span> }
          </div>

          <div class="field">
            <label class="field-label" for="auth-password">
              <span>Password</span>
              @if (mode === 'register') { <span class="field-hint">8–72 characters</span> }
            </label>
            <input id="auth-password" name="password" type="password" [(ngModel)]="password"
                   [autocomplete]="mode === 'register' ? 'new-password' : 'current-password'"
                   [class.invalid]="!!fieldErrors['password']" (input)="clearField('password')" />
            @if (fieldErrors['password']) { <span class="field-err">{{ fieldErrors['password'] }}</span> }
          </div>

          @if (error && !hasFieldErrors()) {
            <div class="alert err">{{ error }}</div>
          }

          <button class="btn primary" type="submit" [disabled]="busy">
            {{ busy ? 'Please wait...' : (mode === 'login' ? 'Sign in' : 'Create account') }}
          </button>
        </form>

        <p class="muted small-text">Reviewing a cut as a client? Open the review link shared by your editor.</p>
      </section>
    </main>
  `,
})
export class LoginComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  mode: 'login' | 'register' = 'login';
  name = '';
  email = '';
  password = '';
  busy = false;
  error = '';
  fieldErrors: Record<string, string> = {};
  expired = false;

  ngOnInit(): void {
    this.auth.setReviewToken(null);
    this.expired = this.route.snapshot.queryParamMap.has('expired');
    if (this.route.snapshot.queryParamMap.get('mode') === 'register') {
      this.mode = 'register';
    }
    if (this.auth.isLoggedIn) {
      this.router.navigate([this.auth.role === 'ADMIN' ? '/admin' : '/projects']);
    }
  }

  switchMode(mode: 'login' | 'register'): void {
    this.mode = mode;
    this.error = '';
    this.fieldErrors = {};
  }

  clearField(field: string): void {
    if (this.fieldErrors[field]) {
      const next = { ...this.fieldErrors };
      delete next[field];
      this.fieldErrors = next;
    }
  }

  hasFieldErrors(): boolean {
    return Object.keys(this.fieldErrors).length > 0;
  }

  submit(): void {
    const errors: Record<string, string> = {};
    const name = this.name.trim();
    const email = this.email.trim();

    if (this.mode === 'register' && !name) {
      errors['name'] = 'Enter your name.';
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors['email'] = 'Enter a valid email address.';
    }
    if (!this.password) {
      errors['password'] = 'Enter your password.';
    } else if (this.mode === 'register' && (this.password.length < 8 || this.password.length > 72)) {
      errors['password'] = 'Password must be 8 to 72 characters long.';
    }

    if (Object.keys(errors).length > 0) {
      this.fieldErrors = errors;
      this.error = 'Please fix the highlighted fields.';
      return;
    }

    this.busy = true;
    this.error = '';
    this.fieldErrors = {};

    const call = this.mode === 'login'
      ? this.auth.login(email, this.password)
      : this.auth.register(name, email, this.password);

    call.subscribe({
      next: r => this.router.navigate([r.user.role === 'ADMIN' ? '/admin' : '/projects']),
      error: e => {
        this.busy = false;
        const parsed = parseApiError(e);
        this.error = parsed.message;
        this.fieldErrors = parsed.fieldErrors;
      },
    });
  }
}

// ---------------------------------------------------------------------------------------------- project list

@Component({
  selector: 'app-projects',
  imports: [FormsModule, RouterLink, DatePipe],
  template: `
    <main class="page">
      <div class="row-between">
        <div>
          <h1>Projects</h1>
          <p class="muted small-text">Upload cuts, track revision rounds, and deliver final files.</p>
        </div>
        <button class="btn primary" type="button" (click)="openCreate()">New project</button>
      </div>

      @if (!loading && items.length > 0) {
        <div class="stats-strip">
          <div class="stat-tile">
            <span class="stat-val">{{ items.length }}</span>
            <span class="stat-lbl">Total projects</span>
          </div>
          <div class="stat-tile">
            <span class="stat-val">{{ countByStatus('IN_REVIEW') }}</span>
            <span class="stat-lbl">In client review</span>
          </div>
          <div class="stat-tile" [class.warn]="totalPendingChanges() > 0">
            <span class="stat-val">{{ totalPendingChanges() }}</span>
            <span class="stat-lbl">Open change requests</span>
          </div>
          <div class="stat-tile">
            <span class="stat-val">{{ countByStatus('APPROVED') + countByStatus('PAID') + countByStatus('DELIVERED') }}</span>
            <span class="stat-lbl">Approved / Delivered</span>
          </div>
        </div>

        <div class="filter-bar">
          <input class="search-input" type="search" [(ngModel)]="query" name="q" placeholder="Search project or client..." />
          <button type="button" class="chip-filter" [class.on]="statusFilter === 'ALL'" (click)="statusFilter = 'ALL'">All</button>
          @for (s of statuses; track s) {
            <button type="button" class="chip-filter" [class.on]="statusFilter === s" (click)="statusFilter = s">
              {{ statusLabel(s) }}
            </button>
          }
        </div>
      }

      @if (loadError) { <div class="alert err">{{ loadError }}</div> }
      @if (loading) { <p class="muted">Loading projects...</p> }

      @if (!loading && items.length === 0) {
        <div class="empty-state">
          <h3>No projects yet</h3>
          <p class="muted small-text">Create a project to upload your first cut and generate a client review link.</p>
          <button class="btn primary" type="button" (click)="openCreate()">Create first project</button>
        </div>
      }

      @if (!loading && items.length > 0 && filtered().length === 0) {
        <div class="empty-state">
          <p class="muted">No projects match your current filter.</p>
          <button class="btn sm" type="button" (click)="query = ''; statusFilter = 'ALL'">Clear filters</button>
        </div>
      }

      <div class="project-grid">
        @for (p of filtered(); track p.projectId) {
          <a class="project-card" [routerLink]="['/projects', p.projectId]">
            <div class="row-between">
              <span class="project-title">{{ p.title }}</span>
              <span class="pill" [class]="statusClass(p.status)">{{ statusLabel(p.status) }}</span>
            </div>
            <div class="text-2 small-text">Client: {{ p.clientName }}</div>
            <div class="row small-text muted">
              <span>{{ p.pendingChanges }} pending {{ p.pendingChanges === 1 ? 'change' : 'changes' }}</span>
              <span>&middot;</span>
              <span>{{ p.remainingRevisionRounds }} {{ p.remainingRevisionRounds === 1 ? 'round' : 'rounds' }} left</span>
            </div>
            <div class="project-meta">
              @if (p.deadline) {
                <span [class.field-err]="p.daysUntilDeadline !== null && p.daysUntilDeadline < 0">
                  Due {{ p.deadline | date: 'd MMM y' }}
                  @if (p.daysUntilDeadline !== null) {
                    @if (p.daysUntilDeadline < 0) { ({{ -p.daysUntilDeadline }}d overdue) }
                    @else if (p.daysUntilDeadline === 0) { (today) }
                    @else { (in {{ p.daysUntilDeadline }}d) }
                  }
                </span>
              } @else {
                <span>No deadline</span>
              }
              <span class="link-btn">Open &rarr;</span>
            </div>
          </a>
        }
      </div>

      @if (creating) {
        <div class="modal-backdrop" (click)="closeCreate()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h2>New project</h2>
              <button type="button" class="btn ghost sm" (click)="closeCreate()">Close</button>
            </div>
            <form class="stack" (ngSubmit)="create()" novalidate>
              <div class="grid2">
                <div class="field">
                  <label class="field-label" for="cp-title">Project title</label>
                  <input id="cp-title" name="title" [(ngModel)]="form.title" maxlength="200"
                         placeholder="Brand Launch Film" [class.invalid]="!!fieldErrors['title']"
                         (input)="clearField('title')" />
                  @if (fieldErrors['title']) { <span class="field-err">{{ fieldErrors['title'] }}</span> }
                </div>

                <div class="field">
                  <label class="field-label" for="cp-client">Client name</label>
                  <input id="cp-client" name="client" [(ngModel)]="form.clientName" maxlength="100"
                         placeholder="Acme Studio" [class.invalid]="!!fieldErrors['clientName']"
                         (input)="clearField('clientName')" />
                  @if (fieldErrors['clientName']) { <span class="field-err">{{ fieldErrors['clientName'] }}</span> }
                </div>

                <div class="field">
                  <label class="field-label" for="cp-deadline">Delivery deadline</label>
                  <input id="cp-deadline" name="deadline" type="date" [(ngModel)]="form.deadline" [min]="today"
                         [class.invalid]="!!fieldErrors['deadline']" (input)="clearField('deadline')" />
                  @if (fieldErrors['deadline']) { <span class="field-err">{{ fieldErrors['deadline'] }}</span> }
                </div>

                <div class="field">
                  <label class="field-label" for="cp-rounds">Included revision rounds</label>
                  <input id="cp-rounds" name="rounds" type="number" min="0" max="50" [(ngModel)]="form.includedRevisions"
                         [class.invalid]="!!fieldErrors['includedRevisions']" (input)="clearField('includedRevisions')" />
                  @if (fieldErrors['includedRevisions']) { <span class="field-err">{{ fieldErrors['includedRevisions'] }}</span> }
                </div>

                <div class="field">
                  <label class="field-label" for="cp-amount">
                    <span>Agreed price</span>
                    <span class="field-hint">Optional</span>
                  </label>
                  <input id="cp-amount" name="amount" type="number" min="0" step="0.01" [(ngModel)]="form.agreedAmount"
                         placeholder="Leave blank if free" [class.invalid]="!!fieldErrors['agreedAmount']"
                         (input)="clearField('agreedAmount')" />
                  @if (fieldErrors['agreedAmount']) { <span class="field-err">{{ fieldErrors['agreedAmount'] }}</span> }
                </div>

                <div class="field">
                  <label class="field-label" for="cp-currency">Currency</label>
                  <input id="cp-currency" name="currency" [(ngModel)]="form.currency" maxlength="3"
                         placeholder="INR" [class.invalid]="!!fieldErrors['currency']"
                         (input)="normalizeCurrency()" />
                  @if (fieldErrors['currency']) { <span class="field-err">{{ fieldErrors['currency'] }}</span> }
                </div>
              </div>

              <div class="field">
                <label class="field-label" for="cp-payinst">
                  <span>Payment details (UPI ID or Bank)</span>
                  <span class="field-hint">Optional</span>
                </label>
                <textarea id="cp-payinst" name="paymentInstructions" [(ngModel)]="form.paymentInstructions" rows="2" maxlength="500"
                          placeholder="e.g. UPI ID or bank transfer details"></textarea>
              </div>

              @if (formError && !hasFieldErrors()) {
                <div class="alert err">{{ formError }}</div>
              } @else if (hasFieldErrors()) {
                <div class="alert err">Please check the highlighted fields below.</div>
              }

              <div class="row-between">
                <button class="btn ghost" type="button" (click)="closeCreate()">Cancel</button>
                <button class="btn primary" type="submit" [disabled]="busy">
                  {{ busy ? 'Creating...' : 'Create project' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </main>
  `,
})
export class ProjectsComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);

  items: OverviewItem[] = [];
  loading = true;
  loadError = '';
  query = '';
  statusFilter: 'ALL' | ProjectStatus = 'ALL';
  statuses: ProjectStatus[] = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PAID', 'DELIVERED'];

  creating = false;
  busy = false;
  formError = '';
  fieldErrors: Record<string, string> = {};
  today = localTodayIso();

  form: {
    title: string;
    clientName: string;
    deadline: string;
    includedRevisions: number | null;
    agreedAmount: number | null;
    currency: string;
    paymentInstructions: string;
  } = {
    title: '',
    clientName: '',
    deadline: localTodayIso(),
    includedRevisions: 2,
    agreedAmount: null,
    currency: 'INR',
    paymentInstructions: '',
  };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.overview().subscribe({
      next: items => { this.items = items; this.loading = false; },
      error: e => { this.loading = false; this.loadError = parseApiError(e).message; },
    });
  }

  statusLabel(s: ProjectStatus): string { return PROJECT_STATUS_LABEL[s]; }

  statusClass(s: ProjectStatus): string {
    if (s === 'APPROVED' || s === 'PAID' || s === 'DELIVERED') return 'pill ok';
    if (s === 'IN_REVIEW') return 'pill brand';
    return 'pill subtle';
  }

  countByStatus(s: ProjectStatus): number {
    return this.items.filter(p => p.status === s).length;
  }

  totalPendingChanges(): number {
    return this.items.reduce((acc, p) => acc + (p.pendingChanges ?? 0), 0);
  }

  filtered(): OverviewItem[] {
    const q = this.query.trim().toLowerCase();
    return this.items.filter(p => {
      if (this.statusFilter !== 'ALL' && p.status !== this.statusFilter) return false;
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.clientName.toLowerCase().includes(q);
    });
  }

  openCreate(): void {
    this.today = localTodayIso();
    this.form = {
      title: '',
      clientName: '',
      deadline: this.today,
      includedRevisions: 2,
      agreedAmount: null,
      currency: 'INR',
      paymentInstructions: '',
    };
    this.formError = '';
    this.fieldErrors = {};
    this.creating = true;
  }

  closeCreate(): void {
    if (this.busy) return;
    this.creating = false;
  }

  normalizeCurrency(): void {
    this.form.currency = (this.form.currency ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    this.clearField('currency');
  }

  clearField(field: string): void {
    if (this.fieldErrors[field]) {
      const next = { ...this.fieldErrors };
      delete next[field];
      this.fieldErrors = next;
    }
  }

  hasFieldErrors(): boolean {
    return Object.keys(this.fieldErrors).length > 0;
  }

  create(): void {
    const errors: Record<string, string> = {};
    const title = this.form.title.trim();
    const clientName = this.form.clientName.trim();
    const currency = (this.form.currency || 'INR').trim().toUpperCase();

    if (!title) errors['title'] = 'Enter a project title.';
    if (!clientName) errors['clientName'] = 'Enter the client name.';
    if (!this.form.deadline) {
      errors['deadline'] = 'Choose a delivery deadline.';
    } else if (this.form.deadline < this.today) {
      errors['deadline'] = 'Deadline must be today or a future date.';
    }

    const rounds = this.form.includedRevisions;
    if (rounds !== null && (rounds < 0 || rounds > 50 || !Number.isInteger(rounds))) {
      errors['includedRevisions'] = 'Must be a whole number from 0 to 50.';
    }

    const amount = this.form.agreedAmount;
    if (amount !== null && amount !== undefined && (Number.isNaN(amount) || amount < 0)) {
      errors['agreedAmount'] = 'Price cannot be negative.';
    }

    if (!/^[A-Z]{3}$/.test(currency)) {
      errors['currency'] = 'Use a 3-letter currency code such as INR or USD.';
    }

    if (Object.keys(errors).length > 0) {
      this.fieldErrors = errors;
      this.formError = 'Please check the highlighted fields.';
      return;
    }

    this.busy = true;
    this.formError = '';
    this.fieldErrors = {};

    const cleanAmount = amount !== null && amount !== undefined && amount > 0
      ? Math.round(amount * 100) / 100
      : null;

    this.api.createProject({
      title,
      clientName,
      deadline: this.form.deadline,
      includedRevisions: rounds ?? 2,
      agreedAmount: cleanAmount,
      currency,
      paymentInstructions: this.form.paymentInstructions.trim() || null,
    }).subscribe({
      next: p => this.router.navigate(['/projects', p.id]),
      error: e => {
        this.busy = false;
        const parsed = parseApiError(e);
        this.formError = parsed.message;
        this.fieldErrors = parsed.fieldErrors;
      },
    });
  }
}

// ---------------------------------------------------------------------------------------------- one project (editor)

@Component({
  selector: 'app-project-page',
  imports: [WorkspaceComponent, FormsModule],
  template: `
    <main class="page wide ws-page">
      @if (error) { <div class="alert err" style="margin-bottom: 0.75rem;">{{ error }}</div> }
      @if (id) {
        <app-workspace #ws [projectId]="id" [editor]="true"
                       (editProject)="project && openEdit(project)"
                       (deleteProject)="confirmDelete = true" />
      }

      @if (editing) {
        <div class="modal-backdrop" (click)="editing = false">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h2>Project details</h2>
              <button type="button" class="btn ghost sm" (click)="editing = false">Close</button>
            </div>
            <form class="stack" (ngSubmit)="saveEdit()" novalidate>
              <div class="grid2">
                <div class="field">
                  <label class="field-label" for="ep-title">Project title</label>
                  <input id="ep-title" name="title" [(ngModel)]="editForm.title" maxlength="200"
                         [class.invalid]="!!editErrors['title']" />
                  @if (editErrors['title']) { <span class="field-err">{{ editErrors['title'] }}</span> }
                </div>
                <div class="field">
                  <label class="field-label" for="ep-client">Client name</label>
                  <input id="ep-client" name="client" [(ngModel)]="editForm.clientName" maxlength="100"
                         [class.invalid]="!!editErrors['clientName']" />
                  @if (editErrors['clientName']) { <span class="field-err">{{ editErrors['clientName'] }}</span> }
                </div>
                <div class="field">
                  <label class="field-label" for="ep-deadline">Delivery deadline</label>
                  <input id="ep-deadline" name="deadline" type="date" [(ngModel)]="editForm.deadline"
                         [class.invalid]="!!editErrors['deadline']" />
                  @if (editErrors['deadline']) { <span class="field-err">{{ editErrors['deadline'] }}</span> }
                </div>
                <div class="field">
                  <label class="field-label" for="ep-rounds">Included revision rounds</label>
                  <input id="ep-rounds" name="rounds" type="number" min="0" max="50" [(ngModel)]="editForm.includedRevisions"
                         [class.invalid]="!!editErrors['includedRevisions']" />
                  @if (editErrors['includedRevisions']) { <span class="field-err">{{ editErrors['includedRevisions'] }}</span> }
                </div>
                <div class="field">
                  <label class="field-label" for="ep-amount">Agreed price ({{ project?.currency || 'INR' }})</label>
                  <input id="ep-amount" name="amount" type="number" min="0" step="0.01" [(ngModel)]="editForm.agreedAmount"
                         [class.invalid]="!!editErrors['agreedAmount']" />
                  @if (editErrors['agreedAmount']) { <span class="field-err">{{ editErrors['agreedAmount'] }}</span> }
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="ep-payinst">Payment details (UPI ID or Bank)</label>
                <textarea id="ep-payinst" name="paymentInstructions" [(ngModel)]="editForm.paymentInstructions" rows="2" maxlength="500"
                          placeholder="e.g. UPI ID or bank transfer details"></textarea>
              </div>
              @if (editMsg) { <div class="alert err">{{ editMsg }}</div> }
              <div class="row-between">
                <button class="btn ghost" type="button" (click)="editing = false">Cancel</button>
                <button class="btn primary" type="submit" [disabled]="editBusy">{{ editBusy ? 'Saving...' : 'Save changes' }}</button>
              </div>
            </form>
          </div>
        </div>
      }

      @if (confirmDelete) {
        <div class="modal-backdrop" (click)="confirmDelete = false">
          <div class="modal" style="max-width: 440px;" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h2>Delete project?</h2>
            </div>
            <p class="text-2 small-text">
              This removes all video versions, comments, change requests, and chat history for
              <b>{{ project?.title }}</b>. This cannot be undone.
            </p>
            @if (error) { <div class="alert err" style="margin-top: 0.75rem;">{{ error }}</div> }
            <div class="row-between" style="margin-top: 1.1rem;">
              <button class="btn ghost" type="button" (click)="confirmDelete = false">Cancel</button>
              <button class="btn danger" type="button" [disabled]="deleteBusy" (click)="remove()">
                {{ deleteBusy ? 'Deleting...' : 'Delete permanently' }}
              </button>
            </div>
          </div>
        </div>
      }
    </main>
  `,
})
export class ProjectPageComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  @ViewChild('ws') workspace?: WorkspaceComponent;

  id = 0;
  project: Project | null = null;
  error = '';

  editing = false;
  editBusy = false;
  editMsg = '';
  editErrors: Record<string, string> = {};
  editForm: {
    title: string;
    clientName: string;
    deadline: string;
    includedRevisions: number | null;
    agreedAmount: number | null;
    paymentInstructions: string;
  } = { title: '', clientName: '', deadline: '', includedRevisions: 2, agreedAmount: null, paymentInstructions: '' };

  confirmDelete = false;
  deleteBusy = false;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.project(this.id).subscribe({
      next: p => (this.project = p),
      error: e => (this.error = parseApiError(e).message),
    });
  }

  openEdit(p: Project): void {
    const latest = this.workspace?.store.project ?? p;
    this.editForm = {
      title: latest.title,
      clientName: latest.clientName,
      deadline: latest.deadline ?? '',
      includedRevisions: latest.includedRevisions,
      agreedAmount: latest.agreedAmount,
      paymentInstructions: latest.paymentInstructions ?? '',
    };
    this.editMsg = '';
    this.editErrors = {};
    this.editing = true;
  }

  saveEdit(): void {
    const errors: Record<string, string> = {};
    const title = this.editForm.title.trim();
    const clientName = this.editForm.clientName.trim();
    if (!title) errors['title'] = 'Project title cannot be empty.';
    if (!clientName) errors['clientName'] = 'Client name cannot be empty.';
    if (Object.keys(errors).length > 0) {
      this.editErrors = errors;
      this.editMsg = 'Please fix the highlighted fields.';
      return;
    }
    this.editBusy = true;
    this.editMsg = '';
    this.editErrors = {};
    this.api.updateProject(this.id, {
      title,
      clientName,
      deadline: this.editForm.deadline || undefined,
      includedRevisions: this.editForm.includedRevisions,
      agreedAmount: this.editForm.agreedAmount,
      paymentInstructions: this.editForm.paymentInstructions.trim(),
    }).subscribe({
      next: updated => {
        this.project = updated;
        this.editBusy = false;
        this.editing = false;
        this.workspace?.store.reloadProject();
      },
      error: e => {
        this.editBusy = false;
        const parsed = parseApiError(e);
        this.editMsg = parsed.message;
        this.editErrors = parsed.fieldErrors;
      },
    });
  }

  remove(): void {
    this.deleteBusy = true;
    this.api.deleteProject(this.id).subscribe({
      next: () => this.router.navigate(['/projects']),
      error: e => {
        this.deleteBusy = false;
        this.error = parseApiError(e).message;
      },
    });
  }
}

// ---------------------------------------------------------------------------------------------- client review page

@Component({
  selector: 'app-review',
  imports: [WorkspaceComponent],
  template: `
    <main class="page wide ws-page">
      @if (error) {
        <div class="auth-shell" style="min-height: 60vh;">
          <div class="auth-card stack">
            <h2>Review link unavailable</h2>
            <div class="alert err">{{ error }}</div>
            <p class="muted small-text">Ask your editor for an updated review link.</p>
          </div>
        </div>
      } @else if (projectId) {
        <app-workspace [projectId]="projectId" [editor]="false" />
      } @else {
        <p class="muted">Opening review room...</p>
      }
    </main>
  `,
})
export class ReviewComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  projectId = 0;
  error = '';

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    const stay = this.route.snapshot.queryParamMap.has('stay');
    this.auth.setReviewToken(token);
    this.api.session().subscribe({
      next: s => {
        if (s.type !== 'CLIENT' || s.projectId == null) {
          this.error = 'This link is not valid.';
          return;
        }
        const pid = s.projectId;
        if (!stay) {
          this.api.finalStatus(pid).subscribe({
            next: f => {
              if (f.approved) {
                this.router.navigate(['/review', token, 'delivery'], { replaceUrl: true });
              } else {
                this.projectId = pid;
              }
            },
            error: () => { this.projectId = pid; },
          });
        } else {
          this.projectId = pid;
        }
      },
      error: e => (this.error = parseApiError(e).message),
    });
  }
}

// ---------------------------------------------------------------------------------------------- admin

@Component({
  selector: 'app-admin',
  imports: [DatePipe, FormsModule],
  template: `
    <main class="page">
      <div class="row-between">
        <div>
          <h1>Administration</h1>
          <p class="muted small-text">System usage and editor account access.</p>
        </div>
        <input class="search-input" type="search" [(ngModel)]="query" name="q" placeholder="Search users..." />
      </div>

      @if (stats; as s) {
        <div class="stats-strip">
          <div class="stat-tile"><span class="stat-val">{{ s.users }}</span><span class="stat-lbl">Users ({{ s.editors }} editors)</span></div>
          <div class="stat-tile"><span class="stat-val">{{ s.projects }}</span><span class="stat-lbl">Projects</span></div>
          <div class="stat-tile"><span class="stat-val">{{ s.versions }}</span><span class="stat-lbl">Video versions</span></div>
          <div class="stat-tile"><span class="stat-val">{{ size(s.storedBytes) }}</span><span class="stat-lbl">Media stored</span></div>
          <div class="stat-tile"><span class="stat-val">{{ s.approvals }}</span><span class="stat-lbl">Approvals</span></div>
        </div>
      }

      @if (error) { <div class="alert err" style="margin-bottom: 0.75rem;">{{ error }}</div> }

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th></th></tr>
          </thead>
          <tbody>
            @for (u of filtered(); track u.id) {
              <tr>
                <td><b>{{ u.name }}</b></td>
                <td class="text-2">{{ u.email }}</td>
                <td><span class="pill subtle">{{ u.role }}</span></td>
                <td>
                  <span class="pill" [class.ok]="u.enabled" [class.err]="!u.enabled">
                    {{ u.enabled ? 'Active' : 'Disabled' }}
                  </span>
                </td>
                <td class="muted">{{ u.createdAt | date: 'd MMM y' }}</td>
                <td style="text-align: right;">
                  @if (u.role !== 'ADMIN') {
                    <button class="btn sm" type="button" (click)="toggle(u)">{{ u.enabled ? 'Disable' : 'Enable' }}</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </main>
  `,
})
export class AdminComponent implements OnInit {
  private api = inject(ApiService);
  users: User[] = [];
  stats: AdminStats | null = null;
  error = '';
  query = '';

  ngOnInit(): void {
    this.api.adminUsers().subscribe({
      next: u => (this.users = u),
      error: e => (this.error = parseApiError(e).message),
    });
    this.api.adminStats().subscribe({ next: s => (this.stats = s), error: () => {} });
  }

  filtered(): User[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.users;
    return this.users.filter(u => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }

  size(n: number): string { return formatBytes(n); }

  toggle(u: User): void {
    this.api.adminSetEnabled(u.id, !u.enabled).subscribe({
      next: r => (u.enabled = r.enabled),
      error: e => (this.error = parseApiError(e).message),
    });
  }
}

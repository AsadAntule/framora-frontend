import { Routes } from '@angular/router';
import { adminGuard, editorGuard, landingGuard } from './core/http';
import { DeliveryPageComponent } from './pages/delivery';
import { LandingPageComponent } from './pages/landing';
import { PricingPageComponent } from './pages/pricing';
import { SettingsComponent } from './pages/settings';
import { AdminComponent, LoginComponent, ProjectPageComponent, ProjectsComponent, ReviewComponent } from './pages/pages';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: LandingPageComponent, canActivate: [landingGuard] },
  { path: 'pricing', component: PricingPageComponent },
  { path: 'settings', component: SettingsComponent, canActivate: [editorGuard] },
  { path: 'login', component: LoginComponent, canActivate: [landingGuard] },
  { path: 'projects', component: ProjectsComponent, canActivate: [editorGuard] },
  { path: 'projects/:id', component: ProjectPageComponent, canActivate: [editorGuard] },
  { path: 'review/:token', component: ReviewComponent },
  { path: 'review/:token/delivery', component: DeliveryPageComponent },
  { path: 'admin', component: AdminComponent, canActivate: [adminGuard] },
  { path: '**', redirectTo: '' },
];

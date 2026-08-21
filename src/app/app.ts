import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import {
  ContainerComponent,
  HeaderComponent,
  HeaderTogglerDirective,
  SidebarBrandComponent,
  SidebarComponent,
  SidebarHeaderComponent,
  SidebarToggleDirective,
} from '@coreui/angular';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ContainerComponent,
    HeaderComponent,
    HeaderTogglerDirective,
    SidebarComponent,
    SidebarBrandComponent,
    SidebarHeaderComponent,
    SidebarToggleDirective,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  /** Used by the header to show sign-in state; stays hidden when unconfigured. */
  protected readonly auth = inject(AuthService);

  protected readonly sidebarId = 'app-sidebar';
  protected readonly year = new Date().getFullYear();

  constructor() {
    // Restores an existing session on load. Resolves harmlessly to "guest mode"
    // when no Supabase project is configured.
    void this.auth.init();
  }
}

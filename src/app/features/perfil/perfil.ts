import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService, PerfilUsuario } from '../../core/auth.service';

@Component({
  selector: 'app-perfil',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './perfil.html',
  styleUrl: './perfil.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Perfil implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly usuario = this.auth.getUsuario();
  readonly perfil = signal<PerfilUsuario | null>(null);
  readonly cargando = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.auth.obtenerPerfil().subscribe({
      next: (respuesta) => {
        this.perfil.set(respuesta.perfil);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No fue posible cargar la información del perfil.');
        this.cargando.set(false);
      }
    });
  }

  iniciales(): string {
    const perfil = this.perfil();
    const nombre = perfil ? `${perfil.nombre} ${perfil.apellido}` : (this.usuario?.usuario || 'U');
    return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((parte) => parte[0]).join('').toUpperCase();
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}

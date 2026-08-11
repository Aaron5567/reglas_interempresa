import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface UsuarioInterempresa {
  id: number;
  iduser: number;
  user: string;
  email: string;
  usuario: string;
  nombre: string;
  apellido: string;
  nivel: number;
  seguridad: number;
  bodega: string | number | null;
}

export interface PerfilUsuario {
  nombre: string;
  apellido: string;
  empleado: number;
  bodega: string | number;
  nombreBodega: string | null;
}

interface PerfilResponse {
  ok: true;
  perfil: PerfilUsuario;
}

interface LoginResponse {
  ok: true;
  usuario: UsuarioInterempresa;
  token: string;
  expiresIn: string;
}

interface Session {
  token: string;
  usuario: UsuarioInterempresa;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storageKey = 'portal_interempresa_session';

  readonly isAuthenticated = signal(this.hasValidSession());

  login(email: string, pass: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${environment.apiUrl}/auth/login`, {
      email: email.trim().toLowerCase(),
      pass
    }).pipe(
      tap((response) => {
        const session: Session = {
          token: response.token,
          usuario: response.usuario
        };

        localStorage.setItem(this.storageKey, JSON.stringify(session));
        this.isAuthenticated.set(true);
      })
    );
  }

  solicitarRecuperacion(email: string): Observable<{ ok: true; msg: string }> {
    return this.http.post<{ ok: true; msg: string }>(`${environment.apiUrl}/auth/olvide-contrasena`, {
      email: email.trim().toLowerCase()
    });
  }

  restablecerPassword(token: string, pass: string): Observable<{ ok: true; msg: string }> {
    return this.http.post<{ ok: true; msg: string }>(`${environment.apiUrl}/auth/restablecer-contrasena`, {
      token,
      pass
    });
  }

  getToken(): string | null {
    return this.getSession()?.token ?? null;
  }

  getUsuario(): UsuarioInterempresa | null {
    return this.getSession()?.usuario ?? null;
  }

  obtenerPerfil(): Observable<PerfilResponse> {
    return this.http.get<PerfilResponse>(`${environment.apiUrl}/auth/perfil`);
  }

  logout(): void {
    localStorage.removeItem(this.storageKey);
    this.isAuthenticated.set(false);
  }

  private hasValidSession(): boolean {
    const token = this.getToken();
    if (!token) return false;

    try {
      const payload = JSON.parse(this.decodeBase64Url(token.split('.')[1])) as {
        exp?: number;
        nivel?: number;
        seguridad?: number;
        iduser?: number;
      };
      const valid = Number(payload.seguridad ?? payload.nivel) === 3
        && Number.isInteger(Number(payload.iduser))
        && Number(payload.iduser) > 0
        && typeof payload.exp === 'number'
        && payload.exp * 1000 > Date.now();

      if (!valid) localStorage.removeItem(this.storageKey);
      return valid;
    } catch {
      localStorage.removeItem(this.storageKey);
      return false;
    }
  }

  private getSession(): Session | null {
    if (typeof localStorage === 'undefined') return null;

    try {
      const value = localStorage.getItem(this.storageKey);
      return value ? JSON.parse(value) as Session : null;
    } catch {
      return null;
    }
  }

  private decodeBase64Url(value = ''): string {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padding = '='.repeat((4 - normalized.length % 4) % 4);
    return decodeURIComponent(escape(atob(normalized + padding)));
  }
}

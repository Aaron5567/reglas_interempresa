import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login').then((m) => m.Login)
  },
  {
    path: 'olvide-contrasena',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/recuperacion/recuperacion').then((m) => m.Recuperacion)
  },
  {
    path: 'restablecer-contrasena',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/recuperacion/recuperacion').then((m) => m.Recuperacion)
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard)
  },
  {
    path: 'configuraciones',
    canActivate: [authGuard],
    loadComponent: () => import('./features/configuraciones/configuraciones').then((m) => m.Configuraciones)
  },
  {
    path: 'pendientes',
    canActivate: [authGuard],
    loadComponent: () => import('./features/pendientes/pendientes').then((m) => m.Pendientes)
  },
  {
    path: 'productos',
    canActivate: [authGuard],
    loadComponent: () => import('./features/productos/productos').then((m) => m.Productos)
  },
  {
    path: 'espacios',
    canActivate: [authGuard],
    loadComponent: () => import('./features/espacios/espacios').then((m) => m.Espacios)
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./features/perfil/perfil').then((m) => m.Perfil)
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' }
];

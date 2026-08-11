import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-recuperacion',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './recuperacion.html',
  styleUrl: './recuperacion.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Recuperacion {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly token = this.route.snapshot.queryParamMap.get('token')?.trim() || '';
  readonly restableciendo = this.route.snapshot.routeConfig?.path === 'restablecer-contrasena';
  readonly loading = signal(false);
  readonly mensaje = signal('');
  readonly error = signal('');
  readonly completado = signal(false);

  readonly solicitudForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] })
  });

  readonly passwordForm = new FormGroup({
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8), Validators.maxLength(72)] }),
    confirmacion: new FormControl('', { nonNullable: true, validators: [Validators.required] })
  });

  solicitar(): void {
    this.error.set('');
    this.mensaje.set('');
    if (this.solicitudForm.invalid) {
      this.solicitudForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.solicitarRecuperacion(this.solicitudForm.controls.email.value).pipe(
      finalize(() => this.loading.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.mensaje.set(respuesta.msg);
        this.completado.set(true);
      },
      error: (error: HttpErrorResponse) => this.error.set(error.error?.msg || 'No fue posible enviar el correo de recuperación.')
    });
  }

  restablecer(): void {
    this.error.set('');
    this.mensaje.set('');
    if (!this.token) {
      this.error.set('El enlace de recuperación no contiene un token válido.');
      return;
    }
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { password, confirmacion } = this.passwordForm.getRawValue();
    if (password !== confirmacion) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      this.error.set('Usa al menos una mayúscula, una minúscula y un número.');
      return;
    }
    this.loading.set(true);
    this.auth.restablecerPassword(this.token, password).pipe(
      finalize(() => this.loading.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.mensaje.set(respuesta.msg);
        this.completado.set(true);
        this.passwordForm.reset();
      },
      error: (error: HttpErrorResponse) => this.error.set(error.error?.msg || 'No fue posible actualizar la contraseña.')
    });
  }
}

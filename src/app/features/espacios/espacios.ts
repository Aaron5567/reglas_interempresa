import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Bodega, ConfiguracionService } from '../configuraciones/configuracion.service';
import { EspacioGuardar, EspaciosService, ProductoEspacio } from './espacios.service';

@Component({
  selector: 'app-espacios',
  imports: [FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './espacios.html',
  styleUrl: './espacios.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Espacios implements OnInit {
  private readonly api = inject(EspaciosService);
  private readonly configuracionApi = inject(ConfiguracionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly empresas = [
    { id: 12, nombre: 'VIPSA' },
    { id: 13, nombre: 'IARSA' },
    { id: 14, nombre: 'DELIRYS' }
  ];
  readonly usuario = this.auth.getUsuario();
  readonly bodegas = signal<Bodega[]>([]);
  readonly empresa = signal<number | null>(null);
  readonly bodega = signal<number | null>(null);
  readonly plantilla = signal<number | null>(null);
  readonly productos = signal<ProductoEspacio[]>([]);
  readonly filtro = signal('');
  readonly minimos = signal<Map<number, number | null>>(new Map());
  readonly maximos = signal<Map<number, number | null>>(new Map());
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal('');
  readonly mensaje = signal('');

  readonly productosFiltrados = computed(() => {
    const termino = this.normalizar(this.filtro());
    if (!termino) return this.productos();
    return this.productos().filter((producto) => [
      producto.item, producto.codigoBarra, producto.descripcion, producto.marca
    ].some((valor) => this.normalizar(valor).includes(termino)));
  });

  readonly totalConfigurados = computed(() => this.productos().filter((producto) => {
    const maximo = this.maximos().get(producto.item);
    return maximo !== null && maximo !== undefined && Number(maximo) > 0;
  }).length);

  readonly totalPendientes = computed(() => Math.max(0, this.productos().length - this.totalConfigurados()));

  ngOnInit(): void {
    this.configuracionApi.listarBodegas().subscribe({
      next: (respuesta) => this.bodegas.set(respuesta.bodegas),
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar las bodegas.')
    });
  }

  consultar(limpiarMensaje = true): void {
    const idPlantilla = Number(this.plantilla());
    const empresa = Number(this.empresa());
    const bodega = Number(this.bodega());
    if (!idPlantilla || !empresa || !bodega) {
      this.error.set('Selecciona empresa, bodega e indica una plantilla válida.');
      return;
    }
    this.error.set('');
    if (limpiarMensaje) this.mensaje.set('');
    this.cargando.set(true);
    this.api.productos(idPlantilla, empresa, bodega).pipe(finalize(() => this.cargando.set(false))).subscribe({
      next: (respuesta) => {
        this.productos.set(respuesta.productos);
        this.minimos.set(new Map(respuesta.productos.map((producto) => [producto.item, producto.espacioMinimo])));
        this.maximos.set(new Map(respuesta.productos.map((producto) => [producto.item, producto.espacioMaximo])));
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar los productos de la plantilla.')
    });
  }

  cambiarContexto(): void {
    this.productos.set([]);
    this.minimos.set(new Map());
    this.maximos.set(new Map());
    this.filtro.set('');
    this.error.set('');
    this.mensaje.set('');
  }

  minimo(item: number): number | null { return this.minimos().get(item) ?? null; }
  maximo(item: number): number | null { return this.maximos().get(item) ?? null; }

  actualizarMinimo(item: number, valor: number | string | null): void {
    const valores = new Map(this.minimos());
    valores.set(item, valor === null || valor === '' ? null : Number(valor));
    this.minimos.set(valores);
  }

  actualizarMaximo(item: number, valor: number | string | null): void {
    const valores = new Map(this.maximos());
    valores.set(item, valor === null || valor === '' ? null : Number(valor));
    this.maximos.set(valores);
  }

  cerrarConfirmacion(): void {
    this.mensaje.set('');
  }

  guardar(): void {
    if (this.guardando()) return;
    const espacios = this.crearEspacios();
    if (espacios === null) return;
    if (espacios.length === 0) {
      this.error.set('Coloca un espacio máximo al menos a un producto.');
      return;
    }
    const payload = {
      idPlantilla: Number(this.plantilla()),
      empresa: Number(this.empresa()),
      bodega: Number(this.bodega()),
      espacios
    };
    this.error.set('');
    this.mensaje.set('');
    this.guardando.set(true);
    this.api.guardar(payload).pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: (respuesta) => {
        this.mensaje.set(respuesta.msg);
        this.consultar(false);
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible guardar los espacios.')
    });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private crearEspacios(): EspacioGuardar[] | null {
    const espacios: EspacioGuardar[] = [];
    for (const producto of this.productos()) {
      const minimoValor = this.minimos().get(producto.item);
      const maximoValor = this.maximos().get(producto.item);
      const minimo = minimoValor === null || minimoValor === undefined ? 0 : Number(minimoValor);
      const maximo = maximoValor === null || maximoValor === undefined ? 0 : Number(maximoValor);
      if (minimo > 0 && maximo <= 0) {
        this.error.set(`El producto ${producto.item} tiene mínimo pero no tiene espacio máximo.`);
        return null;
      }
      if (maximo <= 0) continue;
      if (!Number.isFinite(minimo) || minimo < 0 || minimo > maximo) {
        this.error.set(`El espacio mínimo del producto ${producto.item} debe estar entre cero y el máximo.`);
        return null;
      }
      espacios.push({ item: producto.item, espacioMinimo: minimo, espacioMaximo: maximo });
    }
    return espacios;
  }

  private normalizar(valor: unknown): string {
    return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }
}

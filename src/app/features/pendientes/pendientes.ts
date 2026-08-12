import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ConfiguracionCompleta, ConfiguracionResumen, ConfiguracionService } from '../configuraciones/configuracion.service';
import {
  AlcanceAsignacion,
  AsignacionPendientePayload,
  BodegaCoberturaSemanal,
  CoberturaBodega,
  CoberturaResponse,
  CoberturaSemanalResponse,
  DetallePendientesResponse,
  OperacionPendiente,
  PendientesService,
  VistaPreviaResponse
} from './pendientes.service';

@Component({
  selector: 'app-pendientes',
  imports: [DatePipe, FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './pendientes.html',
  styleUrl: './pendientes.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Pendientes implements OnInit {
  private readonly api = inject(PendientesService);
  private readonly configuracionApi = inject(ConfiguracionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly empresas = [
    { id: 12, nombre: 'VIPSA' },
    { id: 13, nombre: 'IARSA' },
    { id: 14, nombre: 'DELIRYS' }
  ];
  readonly dias = [
    { id: 1, nombre: 'Lunes' }, { id: 2, nombre: 'Martes' },
    { id: 3, nombre: 'Miércoles' }, { id: 4, nombre: 'Jueves' },
    { id: 5, nombre: 'Viernes' }, { id: 6, nombre: 'Sábado' },
    { id: 7, nombre: 'Domingo' }
  ];
  readonly usuario = this.auth.getUsuario();
  readonly configuraciones = signal<ConfiguracionResumen[]>([]);
  readonly empresa = signal<number>(14);
  readonly idPlantilla = signal<number | null>(null);
  readonly dia = signal<number>(5);
  readonly cobertura = signal<CoberturaResponse | null>(null);
  readonly coberturaSemanal = signal<CoberturaSemanalResponse | null>(null);
  readonly vistaAnalisis = signal<'semanal' | 'diaria'>('semanal');
  readonly detalleSemanal = signal<BodegaCoberturaSemanal | null>(null);
  readonly filtroDetalleSemanal = signal('');
  readonly soloPendientesGlobales = signal(true);

  readonly detalle = signal<DetallePendientesResponse | null>(null);
  readonly cargando = signal(false);
  readonly cargandoDetalle = signal(false);
  readonly preparando = signal(false);
  readonly aplicando = signal(false);
  readonly confirmacionAplicacion = signal<{ mensaje: string; insertados: number } | null>(null);
  readonly error = signal('');
  readonly mensaje = signal('');
  readonly alcance = signal<AlcanceAsignacion>('bodega');
  readonly bodegasSeleccionadas = signal<Set<number>>(new Set());
  readonly preview = signal<VistaPreviaResponse | null>(null);
  readonly resumenSeleccionado = signal<ConfiguracionCompleta | null>(null);
  readonly idResumenSeleccionado = signal<number | null>(null);
  readonly cargandoResumen = signal(false);
  readonly filtroProductos = signal('');
  private readonly cacheResumenes = new Map<number, ConfiguracionCompleta>();

  readonly plantillas = computed(() =>
    [...new Set(this.configuraciones()
      .filter((configuracion) => Number(configuracion.Empresa) === this.empresa())
      .map((configuracion) => Number(configuracion.IdPlantilla)))]
      .sort((a, b) => a - b)
  );
  readonly productosDetalleSemanal = computed(() => {
    const bodega = this.detalleSemanal();
    if (!bodega) return [];
    const termino = this.normalizarBusqueda(this.filtroDetalleSemanal());
    return bodega.productos.filter((producto) => {
      if (this.soloPendientesGlobales() && producto.configuradoGlobal) return false;
      if (!termino) return true;
      return [producto.item, producto.codigoBarra, producto.descripcion, producto.marca]
        .some((valor) => this.normalizarBusqueda(valor).includes(termino));
    });
  });

  readonly productosPendientesFiltrados = computed(() => {

    const productos = this.detalle()?.pendientes || [];
    const termino = this.normalizarBusqueda(this.filtroProductos());
    if (!termino) return productos;
    return productos.filter((producto) => [
      producto.item,
      producto.codigoBarra,
      producto.descripcion,
      producto.marca
    ].some((valor) => this.normalizarBusqueda(valor).includes(termino)));
  });
  asignaciones: Record<number, number | null> = {};

  ngOnInit(): void {
    this.configuracionApi.listar().subscribe({
      next: (respuesta) => {
        this.configuraciones.set(respuesta.configuraciones);
        const primera = this.plantillas()[0] || null;
        this.idPlantilla.set(primera);
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar las configuraciones.')
    });
  }

  cambiarEmpresa(value: number): void {
    this.empresa.set(Number(value));
    this.idPlantilla.set(null);
    this.limpiarAnalisis();
    this.cerrarDetalle();
    queueMicrotask(() => this.idPlantilla.set(this.plantillas()[0] || null));
  }

  cambiarVista(value: 'semanal' | 'diaria'): void {
    this.vistaAnalisis.set(value);
    this.limpiarAnalisis();
  }

  limpiarAnalisis(): void {
    this.cobertura.set(null);
    this.coberturaSemanal.set(null);
    this.detalleSemanal.set(null);
  }

  analizar(): void {
    const plantilla = this.idPlantilla();
    if (!plantilla || this.cargando()) return;
    this.error.set('');
    this.mensaje.set('');
    this.limpiarAnalisis();
    this.cargando.set(true);
    if (this.vistaAnalisis() === 'semanal') {
      this.api.coberturaSemanal(plantilla, this.empresa()).pipe(
        finalize(() => this.cargando.set(false))
      ).subscribe({
        next: (respuesta) => this.coberturaSemanal.set(respuesta),
        error: (error) => this.error.set(error.error?.msg || 'No fue posible analizar la cobertura semanal.')
      });
      return;
    }
    this.api.cobertura(plantilla, this.empresa(), this.dia()).pipe(
      finalize(() => this.cargando.set(false))
    ).subscribe({
      next: (respuesta) => this.cobertura.set(respuesta),
      error: (error) => this.error.set(error.error?.msg || 'No fue posible analizar la plantilla.')
    });
  }

  abrirDetalleSemanal(bodega: BodegaCoberturaSemanal): void {
    this.detalleSemanal.set(bodega);
    this.filtroDetalleSemanal.set('');
    this.soloPendientesGlobales.set(true);
  }

  cerrarDetalleSemanal(): void {
    this.detalleSemanal.set(null);
    this.filtroDetalleSemanal.set('');
  }

  revisar(bodega: CoberturaBodega): void {
    const plantilla = this.idPlantilla();
    if (!plantilla) return;
    this.error.set('');
    this.cargandoDetalle.set(true);
    this.api.detalle(plantilla, this.empresa(), bodega.bodega, this.dia()).pipe(
      finalize(() => this.cargandoDetalle.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.detalle.set(respuesta);
        this.asignaciones = Object.fromEntries(respuesta.pendientes.map((producto) => [producto.item, null]));
        this.alcance.set('bodega');
        this.bodegasSeleccionadas.set(new Set([bodega.bodega]));
        this.preview.set(null);
        this.filtroProductos.set('');
        this.resumenSeleccionado.set(null);
        this.idResumenSeleccionado.set(null);

      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar los productos pendientes.')
    });
  }

  cerrarDetalle(): void {
    if (this.aplicando()) return;
    this.limpiarDetalle();
  }

  cerrarConfirmacion(): void {
    this.confirmacionAplicacion.set(null);
  }

  cambiarAsignacion(item: number, idConfiguracion: number | null): void {
    this.asignaciones[item] = idConfiguracion === null ? null : Number(idConfiguracion);
    this.preview.set(null);
    if (Number(idConfiguracion) > 0) this.verResumenConfiguracion(Number(idConfiguracion));
  }

  verResumenConfiguracion(idConfiguracion: number): void {
    const id = Number(idConfiguracion);
    if (!id) return;
    this.idResumenSeleccionado.set(id);
    const cache = this.cacheResumenes.get(id);
    if (cache) {
      this.resumenSeleccionado.set(cache);
      return;
    }
    this.cargandoResumen.set(true);
    this.configuracionApi.obtener(id).pipe(finalize(() => this.cargandoResumen.set(false))).subscribe({
      next: (respuesta) => {
        this.cacheResumenes.set(id, respuesta);
        if (this.idResumenSeleccionado() === id) this.resumenSeleccionado.set(respuesta);
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar el resumen de la configuración.')
    });
  }

  familiaResumen(idConfiguracion: number): number | string {
    return this.detalle()?.configuraciones.find((item) =>
      Number(item.idConfiguracion) === Number(idConfiguracion)
    )?.idFamilia || '—';
  }

  ventaBase(configuracion: ConfiguracionCompleta): string {
    return this.formatearReglas(configuracion.reglas.filter((regla) => Boolean(regla.EsVenta)));
  }

  inicialBase(configuracion: ConfiguracionCompleta): string {
    const dias = configuracion.reglas
      .filter((regla) => Boolean(regla.EsInicial))
      .map((regla) => this.nombreDia(regla.DiaReferencia));
    return dias.length ? dias.join(' + ') : 'Sin días iniciales';
  }

  seguridadVisual(configuracion: ConfiguracionCompleta): string {
    return this.formatearReglas(configuracion.seguridades || []);
  }

  ventaConSeguridad(configuracion: ConfiguracionCompleta): string {
    const reglas = new Map<number, { DiaReferencia: number; Porcentaje: number }>();
    for (const regla of configuracion.reglas.filter((item) => Boolean(item.EsVenta))) {
      reglas.set(Number(regla.DiaReferencia), {
        DiaReferencia: Number(regla.DiaReferencia), Porcentaje: Number(regla.Porcentaje)
      });
    }
    for (const seguridad of configuracion.seguridades || []) {
      const dia = Number(seguridad.DiaReferencia);
      reglas.set(dia, {
        DiaReferencia: dia,
        Porcentaje: Number(reglas.get(dia)?.Porcentaje || 0) + Number(seguridad.Porcentaje)
      });
    }
    return this.formatearReglas([...reglas.values()]);
  }

  tiposVisuales(configuracion: ConfiguracionCompleta): Array<'A' | 'B' | 'C'> {
    return [...new Set(configuracion.tiposABC.map((tipo) => tipo.TipoABC))].sort();
  }

  ventaFinal(configuracion: ConfiguracionCompleta, tipoABC: 'A' | 'B' | 'C'): string {
    const reglas = new Map<number, { DiaReferencia: number; Porcentaje: number }>();
    for (const regla of configuracion.reglas.filter((item) => Boolean(item.EsVenta))) {
      reglas.set(Number(regla.DiaReferencia), {
        DiaReferencia: Number(regla.DiaReferencia), Porcentaje: Number(regla.Porcentaje)
      });
    }
    for (const adicional of configuracion.tiposABC.filter((item) => item.TipoABC === tipoABC)) {
      reglas.set(Number(adicional.DiaReferencia), {
        DiaReferencia: Number(adicional.DiaReferencia), Porcentaje: Number(adicional.Porcentaje)
      });
    }
    for (const seguridad of configuracion.seguridades || []) {
      const dia = Number(seguridad.DiaReferencia);
      reglas.set(dia, {
        DiaReferencia: dia,
        Porcentaje: Number(reglas.get(dia)?.Porcentaje || 0) + Number(seguridad.Porcentaje)
      });
    }
    return this.formatearReglas([...reglas.values()]);
  }

  private formatearReglas(reglas: Array<{ DiaReferencia: number; Porcentaje: number }>): string {
    if (!reglas.length) return 'Sin días configurados';
    return [...reglas]
      .sort((a, b) => Number(a.DiaReferencia) - Number(b.DiaReferencia))
      .map((regla) => {
        const porcentaje = Number(regla.Porcentaje);
        const valor = Number.isInteger(porcentaje) ? porcentaje.toFixed(0) : porcentaje.toFixed(2);
        return `${this.nombreDia(regla.DiaReferencia)} ${valor}%`;
      })
      .join(' + ');
  }

  cambiarAlcance(value: AlcanceAsignacion): void {
    this.alcance.set(value);
    this.preview.set(null);
  }

  alternarBodega(bodega: number): void {
    const seleccion = new Set(this.bodegasSeleccionadas());
    if (seleccion.has(bodega)) seleccion.delete(bodega);
    else seleccion.add(bodega);
    this.bodegasSeleccionadas.set(seleccion);
    this.preview.set(null);
  }

  bodegaSeleccionada(bodega: number): boolean {
    return this.bodegasSeleccionadas().has(Number(bodega));
  }

  totalProductosAsignados(): number {
    return Object.values(this.asignaciones).filter((id) => Number(id) > 0).length;
  }

  totalPendientesGlobal(): number {
    return this.cobertura()?.bodegas.reduce((total, bodega) => total + bodega.pendientes, 0) || 0;
  }

  bodegasCompletas(): number {
    return this.cobertura()?.bodegas.filter((bodega) => bodega.pendientes === 0).length || 0;
  }

  problemasPreview(): OperacionPendiente[] {
    return this.preview()?.operaciones.filter((operacion) =>
      operacion.estado === 'conflicto' || operacion.estado === 'sin_configuracion'
    ) || [];
  }

  preparar(): void {
    const payload = this.crearPayload();
    if (!payload) return;
    this.error.set('');
    this.preparando.set(true);
    this.api.vistaPrevia(payload).pipe(finalize(() => this.preparando.set(false))).subscribe({
      next: (respuesta) => this.preview.set(respuesta),
      error: (error) => this.error.set(error.error?.msg || 'No fue posible preparar la aplicación masiva.')
    });
  }

  aplicar(): void {
    const payload = this.crearPayload();
    const preview = this.preview();
    if (!payload || !preview?.puedeAplicar || this.aplicando()) return;
    this.error.set('');
    this.aplicando.set(true);
    this.api.aplicar(payload).pipe(finalize(() => this.aplicando.set(false))).subscribe({
      next: (respuesta) => {
        this.mensaje.set(respuesta.msg);
        this.confirmacionAplicacion.set({ mensaje: respuesta.msg, insertados: respuesta.insertados });
        this.limpiarDetalle();
        this.analizar();
      },
      error: (error) => {
        this.preview.set(null);
        this.error.set(error.error?.msg || 'No fue posible aplicar los productos pendientes.');
      }
    });
  }

  nombreDia(id: number): string {
    return this.dias.find((dia) => dia.id === Number(id))?.nombre || String(id);
  }

  nombreEmpresa(id: number): string {
    return this.empresas.find((empresa) => empresa.id === Number(id))?.nombre || String(id);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private normalizarBusqueda(valor: unknown): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  private limpiarDetalle(): void {

    this.detalle.set(null);
    this.preview.set(null);
    this.filtroProductos.set('');
    this.resumenSeleccionado.set(null);
    this.idResumenSeleccionado.set(null);
    this.bodegasSeleccionadas.set(new Set());
    this.asignaciones = {};
  }

  private crearPayload(): AsignacionPendientePayload | null {

    const detalle = this.detalle();
    if (!detalle) return null;
    const asignaciones = Object.entries(this.asignaciones)
      .filter(([, idConfiguracion]) => Number(idConfiguracion) > 0)
      .map(([item, idConfiguracion]) => ({ item: Number(item), idConfiguracion: Number(idConfiguracion) }));
    if (asignaciones.length === 0) {
      this.error.set('Selecciona la configuración destino de al menos un producto.');
      return null;
    }
    if (this.alcance() === 'seleccionadas' && this.bodegasSeleccionadas().size === 0) {
      this.error.set('Selecciona al menos una bodega para la aplicación grupal.');
      return null;
    }
    return {
      idPlantilla: detalle.contexto.idPlantilla,
      empresa: detalle.contexto.empresa,
      bodega: detalle.contexto.bodega,
      dia: detalle.contexto.dia,
      alcance: this.alcance(),
      bodegas: [...this.bodegasSeleccionadas()],
      asignaciones
    };
  }
}

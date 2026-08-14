import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import {
  ConfiguracionPayload,
  ConfiguracionCompleta,
  ConfiguracionIdentica,
  ConfiguracionResumen,
  ConfiguracionService,
  Bodega,
  BodegaReplica,
  ProductoPlantilla,
  ReglaConfiguracion,
  SeguridadConfiguracion,
  TipoABC
} from './configuracion.service';

interface EncabezadoDraft {
  idPlantilla: number | null;
  empresa: number | null;
  bodega: number | null;
  diaActual: number;
  frecuencia: string;
}

@Component({
  selector: 'app-configuraciones',
  imports: [FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './configuraciones.html',
  styleUrl: './configuraciones.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Configuraciones implements OnInit {
  private readonly api = inject(ConfiguracionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly dias = [
    { id: 1, nombre: 'Lunes' }, { id: 2, nombre: 'Martes' },
    { id: 3, nombre: 'Miércoles' }, { id: 4, nombre: 'Jueves' },
    { id: 5, nombre: 'Viernes' }, { id: 6, nombre: 'Sábado' },
    { id: 7, nombre: 'Domingo' }
  ];
  readonly empresas = [
    { id: 12, nombre: 'VIPSA' },
    { id: 13, nombre: 'IARSA' },
    { id: 14, nombre: 'DELIRYS' }
  ];
  readonly frecuencias = ['DIARIA', 'SEMANAL', 'QUINCENAL', 'MENSUAL'];

  readonly vista = signal<'lista' | 'asistente'>('lista');
  readonly paso = signal(1);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly configuracionIdentica = signal<ConfiguracionIdentica | null>(null);
  readonly alcanceUnion = signal<'bodega' | 'familia'>('bodega');
  readonly uniendoConfiguracion = signal(false);
  readonly errorUnion = signal('');
  private payloadUnionPendiente: ConfiguracionPayload | null = null;
  readonly configuracionIdenticaEdicion = signal<ConfiguracionIdentica | null>(null);
  readonly consolidandoEdicion = signal(false);
  readonly errorConsolidacion = signal('');
  private payloadConsolidacionPendiente: ConfiguracionPayload | null = null;
  private idConsolidacionOrigen: number | null = null;


  readonly error = signal('');
  readonly mensaje = signal('');
  readonly configuracionAEliminar = signal<ConfiguracionResumen | null>(null);
  readonly eliminando = signal(false);
  readonly configuracionAReplicar = signal<ConfiguracionResumen | null>(null);
  readonly bodegasReplica = signal<BodegaReplica[]>([]);
  readonly bodegasDestinoReplica = signal<Set<number>>(new Set());
  readonly cargandoReplica = signal(false);
  readonly replicando = signal(false);
  readonly errorReplica = signal('');
  readonly idEdicion = signal<number | null>(null);
  readonly configuracionVisual = signal<ConfiguracionCompleta | null>(null);
  readonly visualizando = signal(false);
  readonly configuraciones = signal<ConfiguracionResumen[]>([]);
  readonly bodegas = signal<Bodega[]>([]);
  readonly productos = signal<ProductoPlantilla[]>([]);
  readonly seleccionados = signal<Set<number>>(new Set());
  readonly filtro = signal('');
  readonly filtroEmpresa = signal<number | null>(null);
  readonly filtroPlantilla = signal<number | null>(null);
  readonly filtroBodega = signal<number | null>(null);
  readonly filtroDia = signal<number | null>(null);
  readonly ordenCampo = signal<'id' | 'plantilla' | 'dia' | 'frecuencia' | 'productos' | null>(null);
  readonly ordenDireccion = signal<'asc' | 'desc'>('asc');
  readonly usuario = this.auth.getUsuario();

  encabezado: EncabezadoDraft = this.nuevoEncabezado();
  reglas: ReglaConfiguracion[] = [this.nuevaRegla('venta', 1), this.nuevaRegla('inicial', 2)];
  seguridades: SeguridadConfiguracion[] = [];
  tiposABC: TipoABC[] = [];

  readonly plantillasDisponibles = computed(() =>
    [...new Set(this.configuraciones().map((configuracion) => Number(configuracion.IdPlantilla)))]
      .sort((a, b) => a - b)
  );

  readonly bodegasDisponibles = computed(() =>
    [...new Set(this.configuraciones().map((configuracion) => Number(configuracion.Bodega)))]
      .sort((a, b) => a - b)
  );

  readonly configuracionesVisibles = computed(() => {
    const empresa = this.filtroEmpresa();
    const plantilla = this.filtroPlantilla();
    const bodega = this.filtroBodega();
    const dia = this.filtroDia();
    const campo = this.ordenCampo();
    const direccion = this.ordenDireccion();
    const resultado = this.configuraciones().filter((configuracion) =>
      (empresa === null || Number(configuracion.Empresa) === Number(empresa))
      && (plantilla === null || Number(configuracion.IdPlantilla) === Number(plantilla))
      && (bodega === null || Number(configuracion.Bodega) === Number(bodega))
      && (dia === null || Number(configuracion.DiaActual) === Number(dia))
    );
    if (!campo) return resultado;

    const factor = direccion === 'asc' ? 1 : -1;
    return [...resultado].sort((a, b) => {
      if (campo === 'frecuencia') {
        return String(a.Frecuencia).localeCompare(String(b.Frecuencia), 'es', { sensitivity: 'base' }) * factor;
      }
      const valores = {
        id: [a.IdConfiguracion, b.IdConfiguracion],
        plantilla: [a.IdPlantilla, b.IdPlantilla],
        dia: [a.DiaActual, b.DiaActual],
        productos: [a.TotalItems, b.TotalItems]
      };
      const [valorA, valorB] = valores[campo];
      return (Number(valorA) - Number(valorB)) * factor;
    });
  });

  readonly productosFiltrados = computed(() => {
    const busquedaMultiple = this.busquedaMultiple();
    if (busquedaMultiple.activa) {
      const items = new Set(busquedaMultiple.items);
      return this.productos().filter((producto) => items.has(Number(producto.item)));
    }

    const termino = this.normalizarBusqueda(this.filtro());
    if (!termino) return this.productos();
    return this.productos().filter((producto) => [
      producto.item,
      producto.codigoBarra,
      producto.descripcion,
      producto.marca
    ].some((valor) => this.normalizarBusqueda(valor).includes(termino)));
  });

  readonly busquedaMultiple = computed(() => {
    const texto = this.filtro().trim();
    if (!texto) return { activa: false, items: [] as number[] };

    const tieneSeparadorDeLista = /[,;\n\r]/.test(texto);
    const partes = texto.split(/[\s,;]+/).filter(Boolean);
    const esListaSeparadaPorEspacios = partes.length > 1 && partes.every((parte) => /^\d+$/.test(parte));
    const activa = tieneSeparadorDeLista || esListaSeparadaPorEspacios;
    if (!activa) return { activa: false, items: [] as number[] };

    const items = [...new Set(
      partes
        .filter((parte) => /^\d+$/.test(parte))
        .map((parte) => Number(parte))
        .filter((item) => Number.isSafeInteger(item) && item > 0)
    )];
    return { activa: true, items };
  });

  readonly resumenBusquedaMultiple = computed(() => {
    const items = this.busquedaMultiple().items;
    const productosPorItem = new Map(this.productos().map((producto) => [Number(producto.item), producto]));
    const encontrados = items.filter((item) => productosPorItem.has(item));
    const noEncontrados = items.filter((item) => !productosPorItem.has(item));
    const configurados = encontrados.filter((item) => productosPorItem.get(item)?.estado === 'configurado');

    return {
      ingresados: items.length,
      encontrados: encontrados.length,
      disponibles: encontrados.length - configurados.length,
      configurados: configurados.length,
      noEncontrados
    };
  });

  readonly totalProductosPlantilla = computed(() => this.productos().length);

  readonly totalConfigurados = computed(() =>
    this.productos().filter((producto) => producto.estado === 'configurado').length
  );

  readonly totalSeleccionados = computed(() => {
    const seleccion = this.seleccionados();
    return this.productos().filter((producto) => seleccion.has(producto.item)).length;
  });

  readonly totalPendientes = computed(() => {
    const seleccion = this.seleccionados();
    return this.productos().filter((producto) =>
      producto.estado !== 'configurado' && !seleccion.has(producto.item)
    ).length;
  });

  ngOnInit(): void {
    this.cargarBodegas();
    this.cargarConfiguraciones();
  }

  nombreDia(id: number): string {
    return this.dias.find((dia) => dia.id === Number(id))?.nombre || `Día ${id}`;
  }

  nombreEmpresa(id: number | null): string {
    const empresa = this.empresas.find((item) => item.id === Number(id));
    return empresa ? `${empresa.id} — ${empresa.nombre}` : String(id || "Sin empresa");
  }

  nombreBodega(id: number | null): string {
    const bodega = this.bodegas().find((item) => Number(item.idbodega) === Number(id));
    return bodega ? bodega.bodega : String(id || "Sin bodega");
  }

  alternarOrden(campo: 'id' | 'plantilla' | 'dia' | 'frecuencia' | 'productos'): void {
    if (this.ordenCampo() === campo) {
      this.ordenDireccion.update((direccion) => direccion === 'asc' ? 'desc' : 'asc');
      return;
    }
    this.ordenCampo.set(campo);
    this.ordenDireccion.set('asc');
  }

  iconoOrden(campo: 'id' | 'plantilla' | 'dia' | 'frecuencia' | 'productos'): string {
    if (this.ordenCampo() !== campo) return '↕';
    return this.ordenDireccion() === 'asc' ? '↑' : '↓';
  }

  limpiarFiltrosConfiguraciones(): void {
    this.filtroEmpresa.set(null);
    this.filtroPlantilla.set(null);
    this.filtroBodega.set(null);
    this.filtroDia.set(null);
    this.ordenCampo.set(null);
    this.ordenDireccion.set('asc');
  }

  abrirAsistente(): void {
    this.idEdicion.set(null);
    this.encabezado = this.nuevoEncabezado();
    this.reglas = [this.nuevaRegla('venta', 1), this.nuevaRegla('inicial', 2)];
    this.seguridades = [];
    this.tiposABC = [];
    this.productos.set([]);
    this.seleccionados.set(new Set());
    this.error.set('');
    this.mensaje.set('');
    this.paso.set(1);
    this.vista.set('asistente');
  }

  ver(configuracion: ConfiguracionResumen): void {
    this.error.set("");
    this.visualizando.set(true);
    this.api.obtener(configuracion.IdConfiguracion).pipe(
      finalize(() => this.visualizando.set(false))
    ).subscribe({
      next: (respuesta) => this.configuracionVisual.set(respuesta),
      error: (error) => this.error.set(error.error?.msg || "No fue posible visualizar la configuración.")
    });
  }

  cerrarVisualizacion(): void {
    this.configuracionVisual.set(null);
  }

  ventaBase(configuracion: ConfiguracionCompleta): string {
    const reglas = configuracion.reglas.filter((regla) => Boolean(regla.EsVenta));
    return this.formatearReglas(reglas);
  }

  inicialBase(configuracion: ConfiguracionCompleta): string {
    const dias = configuracion.reglas
      .filter((regla) => Boolean(regla.EsInicial))
      .map((regla) => this.nombreDia(regla.DiaReferencia));
    return dias.length ? dias.join(" + ") : "Sin días iniciales";
  }

  tiposVisuales(configuracion: ConfiguracionCompleta): Array<"A" | "B" | "C"> {
    return [...new Set(configuracion.tiposABC.map((tipo) => tipo.TipoABC))].sort();
  }

  ventaFinal(configuracion: ConfiguracionCompleta, tipoABC: "A" | "B" | "C"): string {
    const reglasPorDia = new Map<number, { DiaReferencia: number; Porcentaje: number }>();

    for (const regla of configuracion.reglas.filter((item) => Boolean(item.EsVenta))) {
      reglasPorDia.set(Number(regla.DiaReferencia), {
        DiaReferencia: Number(regla.DiaReferencia),
        Porcentaje: Number(regla.Porcentaje)
      });
    }

    for (const adicional of configuracion.tiposABC.filter((item) => item.TipoABC === tipoABC)) {
      reglasPorDia.set(Number(adicional.DiaReferencia), {
        DiaReferencia: Number(adicional.DiaReferencia),
        Porcentaje: Number(adicional.Porcentaje)
      });
    }

    for (const seguridad of configuracion.seguridades || []) {
      const dia = Number(seguridad.DiaReferencia);
      const existente = reglasPorDia.get(dia);
      reglasPorDia.set(dia, {
        DiaReferencia: dia,
        Porcentaje: Number(existente?.Porcentaje || 0) + Number(seguridad.Porcentaje)
      });
    }

    return this.formatearReglas([...reglasPorDia.values()]);
  }

  private formatearReglas(reglas: Array<{ DiaReferencia: number; Porcentaje: number }>): string {
    if (reglas.length === 0) return "Sin días de venta";
    return reglas
      .sort((a, b) => Number(a.DiaReferencia) - Number(b.DiaReferencia))
      .map((regla) => {
        const porcentaje = Number(regla.Porcentaje);
        const valor = Number.isInteger(porcentaje) ? porcentaje.toFixed(0) : porcentaje.toFixed(2);
        return this.nombreDia(regla.DiaReferencia) + " " + valor + "%";
      })
      .join(" + ");
  }

  editar(configuracion: ConfiguracionResumen): void {
    this.error.set("");
    this.cargando.set(true);
    this.api.obtener(configuracion.IdConfiguracion).pipe(
      finalize(() => this.cargando.set(false))
    ).subscribe({
      next: (respuesta) => {
        const encabezado = respuesta.encabezado;
        this.idEdicion.set(encabezado.IdConfiguracion);
        this.encabezado = {
          idPlantilla: Number(encabezado.IdPlantilla),
          empresa: Number(encabezado.Empresa),
          bodega: Number(encabezado.Bodega),
          diaActual: Number(encabezado.DiaActual),
          frecuencia: encabezado.Frecuencia
        };
        this.reglas = respuesta.reglas.map((regla) => ({
          diaReferencia: Number(regla.DiaReferencia),
          esVenta: Boolean(regla.EsVenta),
          esInicial: Boolean(regla.EsInicial),
          porcentaje: Number(regla.Porcentaje)
        }));
        this.seguridades = (respuesta.seguridades || []).map((seguridad) => ({
          diaReferencia: Number(seguridad.DiaReferencia),
          porcentaje: Number(seguridad.Porcentaje)
        }));
        this.tiposABC = respuesta.tiposABC.map((tipo) => ({
          tipoABC: tipo.TipoABC,
          diaReferencia: Number(tipo.DiaReferencia),
          porcentaje: Number(tipo.Porcentaje)
        }));
        this.seleccionados.set(new Set(respuesta.detalles.map((detalle) => Number(detalle.Item))));
        this.productos.set([]);
        this.paso.set(1);
        this.vista.set("asistente");
      },
      error: (error) => this.error.set(error.error?.msg || "No fue posible cargar la configuración.")
    });
  }

  cancelar(): void {
    this.vista.set('lista');
    this.error.set('');
  }

  siguiente(): void {
    this.error.set('');
    const actual = this.paso();
    if (actual === 1 && !this.validarEncabezado()) return;
    if (actual === 2 && !this.validarReglas()) return;
    if (actual === 2) {
      this.paso.set(3);
      this.cargarProductos();
      return;
    }
    if (actual === 3 && this.seleccionados().size === 0) {
      this.error.set('Selecciona al menos un producto para continuar.');
      return;
    }
    if (actual < 5) this.paso.set(actual + 1);
  }

  anterior(): void {
    if (this.paso() > 1) this.paso.update((value) => value - 1);
  }

  reglasVenta(): ReglaConfiguracion[] {
    return this.reglas.filter((regla) => regla.esVenta);
  }

  reglasIniciales(): ReglaConfiguracion[] {
    return this.reglas.filter((regla) => regla.esInicial);
  }

  agregarRegla(tipo: 'venta' | 'inicial'): void {
    const diasUsados = new Set(this.reglas
      .filter((regla) => tipo === 'venta' ? regla.esVenta : regla.esInicial)
      .map((regla) => Number(regla.diaReferencia)));
    const diaDisponible = this.dias.find((dia) => !diasUsados.has(dia.id));
    if (!diaDisponible) {
      this.error.set(tipo === 'venta'
        ? 'Los siete días ya están utilizados en Venta.'
        : 'Los siete días ya están utilizados en Inicial.');
      return;
    }
    this.error.set('');
    this.reglas = [...this.reglas, this.nuevaRegla(tipo, diaDisponible.id)];
  }

  eliminarRegla(regla: ReglaConfiguracion): void {
    if (this.reglas.length > 1) this.reglas = this.reglas.filter((item) => item !== regla);
  }

  agregarSeguridad(): void {
    const diasUsados = new Set(this.seguridades.map((seguridad) => Number(seguridad.diaReferencia)));
    const diaDisponible = this.dias.find((dia) => !diasUsados.has(dia.id));
    if (!diaDisponible) {
      this.error.set('Los siete días ya tienen un margen de seguridad.');
      return;
    }
    this.error.set('');
    this.seguridades = [...this.seguridades, { diaReferencia: diaDisponible.id, porcentaje: 100 }];
  }

  eliminarSeguridad(index: number): void {
    this.seguridades = this.seguridades.filter((_, position) => position !== index);
  }

  seguridadVisual(configuracion: ConfiguracionCompleta): string {
    return this.formatearReglas(configuracion.seguridades || []);
  }

  ventaConSeguridad(configuracion: ConfiguracionCompleta): string {
    const reglasPorDia = new Map<number, { DiaReferencia: number; Porcentaje: number }>();
    for (const regla of configuracion.reglas.filter((item) => Boolean(item.EsVenta))) {
      reglasPorDia.set(Number(regla.DiaReferencia), {
        DiaReferencia: Number(regla.DiaReferencia),
        Porcentaje: Number(regla.Porcentaje)
      });
    }
    for (const seguridad of configuracion.seguridades || []) {
      const dia = Number(seguridad.DiaReferencia);
      const existente = reglasPorDia.get(dia);
      reglasPorDia.set(dia, {
        DiaReferencia: dia,
        Porcentaje: Number(existente?.Porcentaje || 0) + Number(seguridad.Porcentaje)
      });
    }
    return this.formatearReglas([...reglasPorDia.values()]);
  }

  agregarABC(): void {
    this.tiposABC = [...this.tiposABC, { tipoABC: 'A', diaReferencia: 1, porcentaje: 100 }];
  }

  eliminarABC(index: number): void {
    this.tiposABC = this.tiposABC.filter((_, position) => position !== index);
  }

  alternarProducto(producto: ProductoPlantilla): void {
    if (producto.estado === 'configurado') return;
    const seleccion = new Set(this.seleccionados());
    if (seleccion.has(producto.item)) seleccion.delete(producto.item);
    else seleccion.add(producto.item);
    this.seleccionados.set(seleccion);
  }

  estaSeleccionado(item: number): boolean {
    return this.seleccionados().has(item);
  }

  seleccionarDisponibles(): void {
    const seleccion = new Set(this.seleccionados());
    for (const producto of this.productosFiltrados()) {
      if (producto.estado !== 'configurado') seleccion.add(producto.item);
    }
    this.seleccionados.set(seleccion);
  }

  limpiarSeleccion(): void {
    this.seleccionados.set(new Set());
  }

  guardar(): void {
    if (this.guardando()) return;
    this.error.set('');
    this.guardando.set(true);
    const id = this.idEdicion();
    const payload = this.crearPayload();
    const solicitud = id === null ? this.api.crear(payload) : this.api.actualizar(id, payload);

    solicitud.pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: (respuesta) => {
        this.mensaje.set(
          id === null
            ? 'Configuración #' + respuesta.idConfiguracion + ' creada correctamente.'
            : 'Configuración #' + respuesta.idConfiguracion + ' actualizada correctamente.'
        );
        this.idEdicion.set(null);
        this.vista.set('lista');
        this.cargarConfiguraciones();
      },
      error: (error) => {
        if (id === null && error.error?.codigo === 'CONFIGURACION_IDENTICA' && error.error?.configuracion) {
          this.payloadUnionPendiente = payload;
          this.configuracionIdentica.set(error.error.configuracion);
          this.alcanceUnion.set('bodega');
          this.errorUnion.set('');
          return;
        }
        if (id !== null && error.error?.codigo === 'CONFIGURACION_IDENTICA_EDICION' && error.error?.configuracion) {
          this.payloadConsolidacionPendiente = payload;
          this.idConsolidacionOrigen = id;
          this.configuracionIdenticaEdicion.set(error.error.configuracion);
          this.errorConsolidacion.set('');
          return;
        }
        this.error.set(error.error?.msg || 'No fue posible guardar la configuración.');
      }
    });
  }

  cancelarUnion(): void {
    if (this.uniendoConfiguracion()) return;
    this.configuracionIdentica.set(null);
    this.payloadUnionPendiente = null;
    this.errorUnion.set('');
  }

  confirmarUnion(): void {
    const existente = this.configuracionIdentica();
    const payload = this.payloadUnionPendiente;
    if (!existente || !payload || this.uniendoConfiguracion()) return;
    this.errorUnion.set('');
    this.uniendoConfiguracion.set(true);
    this.api.unirIdentica(payload, this.alcanceUnion()).pipe(
      finalize(() => this.uniendoConfiguracion.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.configuracionIdentica.set(null);
        this.payloadUnionPendiente = null;
        this.mensaje.set(respuesta.msg + '. Configuración #' + respuesta.idConfiguracion + '.');
        this.idEdicion.set(null);
        this.vista.set('lista');
        this.cargarConfiguraciones();
      },
      error: (error) => this.errorUnion.set(error.error?.msg || 'No fue posible agregar los productos a la configuración existente.')
    });
  }

  cancelarConsolidacion(): void {
    if (this.consolidandoEdicion()) return;
    this.configuracionIdenticaEdicion.set(null);
    this.payloadConsolidacionPendiente = null;
    this.idConsolidacionOrigen = null;
    this.errorConsolidacion.set('');
  }

  confirmarConsolidacion(): void {
    const existente = this.configuracionIdenticaEdicion();
    const payload = this.payloadConsolidacionPendiente;
    const idOrigen = this.idConsolidacionOrigen;
    if (!existente || !payload || !idOrigen || this.consolidandoEdicion() || Number(existente.replicasDependientes) > 0) return;
    this.errorConsolidacion.set('');
    this.consolidandoEdicion.set(true);
    this.api.consolidarEdicion(idOrigen, payload).pipe(
      finalize(() => this.consolidandoEdicion.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.configuracionIdenticaEdicion.set(null);
        this.payloadConsolidacionPendiente = null;
        this.idConsolidacionOrigen = null;
        this.mensaje.set(respuesta.msg);
        this.idEdicion.set(null);
        this.vista.set('lista');
        this.cargarConfiguraciones();
      },
      error: (error) => this.errorConsolidacion.set(error.error?.msg || 'No fue posible consolidar las configuraciones.')
    });
  }

  cambiarEstado(configuracion: ConfiguracionResumen): void {

    this.error.set('');
    this.api.cambiarEstado(configuracion.IdConfiguracion, !Boolean(configuracion.Activo)).subscribe({
      next: (respuesta) => {
        this.mensaje.set(respuesta.msg);
        this.cargarConfiguraciones();
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible cambiar el estado.')
    });
  }

  abrirReplica(configuracion: ConfiguracionResumen): void {
    this.configuracionAReplicar.set(configuracion);
    this.bodegasReplica.set([]);
    this.bodegasDestinoReplica.set(new Set());
    this.errorReplica.set('');
    this.cargandoReplica.set(true);
    this.api.opcionesReplica(configuracion.IdConfiguracion).pipe(
      finalize(() => this.cargandoReplica.set(false))
    ).subscribe({
      next: (respuesta) => this.bodegasReplica.set(respuesta.bodegas),
      error: (error) => this.errorReplica.set(error.error?.msg || 'No fue posible consultar las bodegas disponibles.')
    });
  }

  cerrarReplica(): void {
    if (this.replicando()) return;
    this.configuracionAReplicar.set(null);
    this.bodegasReplica.set([]);
    this.bodegasDestinoReplica.set(new Set());
    this.errorReplica.set('');
  }

  alternarBodegaReplica(bodega: BodegaReplica): void {
    if (bodega.disabled || this.replicando()) return;
    const seleccion = new Set(this.bodegasDestinoReplica());
    if (seleccion.has(bodega.idbodega)) seleccion.delete(bodega.idbodega);
    else seleccion.add(bodega.idbodega);
    this.bodegasDestinoReplica.set(seleccion);
  }

  estaSeleccionadaReplica(idBodega: number): boolean {
    return this.bodegasDestinoReplica().has(Number(idBodega));
  }

  seleccionarTodasLasBodegasReplica(): void {
    const disponibles = this.bodegasReplica()
      .filter((bodega) => !bodega.disabled)
      .map((bodega) => Number(bodega.idbodega));
    this.bodegasDestinoReplica.set(new Set(disponibles));
  }

  confirmarReplica(): void {
    const origen = this.configuracionAReplicar();
    const bodegas = [...this.bodegasDestinoReplica()];
    if (!origen || this.replicando()) return;
    if (bodegas.length === 0) {
      this.errorReplica.set('Selecciona al menos una bodega disponible.');
      return;
    }

    this.errorReplica.set('');
    this.replicando.set(true);
    this.api.replicar(origen.IdConfiguracion, bodegas).pipe(
      finalize(() => this.replicando.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.configuracionAReplicar.set(null);
        this.bodegasReplica.set([]);
        this.bodegasDestinoReplica.set(new Set());
        this.mensaje.set(respuesta.msg);
        this.cargarConfiguraciones();
      },
      error: (error) => this.errorReplica.set(error.error?.msg || 'No fue posible replicar la configuración.')
    });
  }

  solicitarEliminar(configuracion: ConfiguracionResumen): void {
    this.error.set("");
    if (Boolean(configuracion.Activo)) {
      this.error.set("Primero debes desactivar la configuración antes de eliminarla.");
      return;
    }
    this.configuracionAEliminar.set(configuracion);
  }

  cancelarEliminar(): void {
    if (this.eliminando()) return;
    this.configuracionAEliminar.set(null);
  }

  confirmarEliminar(): void {
    const configuracion = this.configuracionAEliminar();
    if (configuracion === null || this.eliminando()) return;
    this.eliminando.set(true);
    this.api.eliminar(configuracion.IdConfiguracion).pipe(
      finalize(() => this.eliminando.set(false))
    ).subscribe({
      next: (respuesta) => {
        this.configuracionAEliminar.set(null);
        this.mensaje.set(respuesta.msg);
        this.cargarConfiguraciones();
      },
      error: (error) => {
        this.configuracionAEliminar.set(null);
        this.error.set(error.error?.msg || "No fue posible eliminar la configuración.");
      }
    });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private cargarBodegas(): void {
    this.api.listarBodegas().subscribe({
      next: (respuesta) => this.bodegas.set(respuesta.bodegas),
      error: (error) => this.error.set(error.error?.msg || "No fue posible consultar las bodegas.")
    });
  }

  private cargarConfiguraciones(): void {
    this.cargando.set(true);
    this.api.listar().pipe(finalize(() => this.cargando.set(false))).subscribe({
      next: (respuesta) => this.configuraciones.set(respuesta.configuraciones),
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar las configuraciones.')
    });
  }

  private cargarProductos(): void {
    const encabezado = this.encabezado;
    this.cargando.set(true);
    this.productos.set([]);
    this.api.productos(
      Number(encabezado.idPlantilla),
      Number(encabezado.empresa),
      Number(encabezado.bodega),
      Number(encabezado.diaActual),
      this.idEdicion() || 0
    ).pipe(finalize(() => this.cargando.set(false))).subscribe({
      next: (respuesta) => {
        this.productos.set(respuesta.productos);
        this.seleccionados.set(new Set(respuesta.productos.filter((producto) => producto.seleccionado).map((producto) => producto.item)));
      },
      error: (error) => this.error.set(error.error?.msg || 'No fue posible consultar los productos de la plantilla.')
    });
  }

  private validarEncabezado(): boolean {
    if (!this.encabezado.idPlantilla || !this.encabezado.empresa || !this.encabezado.bodega || !this.encabezado.frecuencia) {
      this.error.set('Completa plantilla, empresa, bodega, día y frecuencia.');
      return false;
    }
    return true;
  }

  private validarReglas(): boolean {
    const diasVenta = this.reglas.filter((regla) => regla.esVenta).map((regla) => Number(regla.diaReferencia));
    const diasIniciales = this.reglas.filter((regla) => regla.esInicial).map((regla) => Number(regla.diaReferencia));
    if (new Set(diasVenta).size !== diasVenta.length) {
      this.error.set('No puedes repetir un día dentro de Venta.');
      return false;
    }
    if (new Set(diasIniciales).size !== diasIniciales.length) {
      this.error.set('No puedes repetir un día dentro de Inicial.');
      return false;
    }
    if (this.reglas.some((regla) => regla.porcentaje < 0 || regla.porcentaje > 100)) {
      this.error.set('Los porcentajes deben estar entre 0 y 100.');
      return false;
    }
    const diasSeguridad = this.seguridades.map((seguridad) => Number(seguridad.diaReferencia));
    if (new Set(diasSeguridad).size !== diasSeguridad.length) {
      this.error.set('No puedes repetir un día dentro del margen de seguridad.');
      return false;
    }
    if (this.seguridades.some((seguridad) => seguridad.porcentaje < 0 || seguridad.porcentaje > 100)) {
      this.error.set('Los porcentajes de seguridad deben estar entre 0 y 100.');
      return false;
    }
    return true;
  }

  private normalizarBusqueda(valor: unknown): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  private crearPayload(): ConfiguracionPayload {

    return {
      encabezado: {
        idPlantilla: Number(this.encabezado.idPlantilla),
        empresa: Number(this.encabezado.empresa),
        bodega: Number(this.encabezado.bodega),
        diaActual: Number(this.encabezado.diaActual),
        frecuencia: this.encabezado.frecuencia
      },
      reglas: this.reglas,
      items: [...this.seleccionados()],
      seguridades: this.seguridades,
      tiposABC: this.tiposABC
    };
  }

  private nuevoEncabezado(): EncabezadoDraft {
    return { idPlantilla: null, empresa: null, bodega: null, diaActual: 1, frecuencia: 'SEMANAL' };
  }

  private nuevaRegla(tipo: 'venta' | 'inicial', diaReferencia: number): ReglaConfiguracion {
    return {
      diaReferencia,
      esVenta: tipo === 'venta',
      esInicial: tipo === 'inicial',
      porcentaje: 100
    };
  }
}

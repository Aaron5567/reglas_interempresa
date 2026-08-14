import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ConfiguracionCompleta, ConfiguracionResumen, ConfiguracionService } from '../configuraciones/configuracion.service';
import { AccionProducto, AlcanceProducto, ConfiguracionMovimiento, MovimientoPayload, OrigenMovimiento, ProductoUbicado, ProductosService, UbicacionProducto, VistaPreviaMovimiento } from './productos.service';

@Component({
  selector: 'app-productos', imports: [FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './productos.html', styleUrl: './productos.css', changeDetection: ChangeDetectionStrategy.OnPush
})
export class Productos implements OnInit {
  private readonly api = inject(ProductosService);
  private readonly configuracionApi = inject(ConfiguracionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly empresas = [{ id: 12, nombre: 'VIPSA' }, { id: 13, nombre: 'IARSA' }, { id: 14, nombre: 'DELIRYS' }];
  readonly dias = ['','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  readonly usuario = this.auth.getUsuario();
  readonly configuraciones = signal<ConfiguracionResumen[]>([]);
  readonly empresa = signal(14); readonly plantilla = signal<number | null>(null); readonly termino = signal('');
  readonly productos = signal<ProductoUbicado[]>([]); readonly buscando = signal(false); readonly error = signal('');
  readonly origen = signal<OrigenMovimiento | null>(null); readonly destinos = signal<ConfiguracionMovimiento[]>([]);
  readonly seleccionados = signal<Set<number>>(new Set()); readonly accion = signal<AccionProducto>('mover');
  readonly destino = signal<number | null>(null);
  readonly resumenDestino = signal<ConfiguracionCompleta | null>(null);
  readonly resumenOrigen = signal<ConfiguracionCompleta | null>(null);
  readonly idOrigenSolicitado = signal<number | null>(null);

  readonly cargandoResumenDestino = signal(false);
  private readonly cacheResumenes = new Map<number, ConfiguracionCompleta>();
  readonly alcance
 = signal<AlcanceProducto>('configuracion');
  readonly bodegasSeleccionadas = signal<Set<number>>(new Set()); readonly preview = signal<VistaPreviaMovimiento | null>(null);
  readonly preparando = signal(false); readonly aplicando = signal(false);
  readonly confirmacion = signal<{ mensaje: string; total: number } | null>(null);
  readonly plantillas = computed(() => [...new Set(this.configuraciones().filter(c => Number(c.Empresa) === this.empresa()).map(c => Number(c.IdPlantilla)))].sort((a,b) => a-b));
  readonly productosOrigen = computed(() => { const id = this.origen()?.idConfiguracion; return id ? this.productos().filter(p => p.ubicaciones.some(u => u.idConfiguracion === id)) : []; });
  readonly bodegasAlcance = computed(() => { const o = this.origen(); if (!o) return []; const mapa = new Map<number,string>(); this.configuraciones().filter(c => Number(c.Empresa) === o.empresa && Number(c.IdPlantilla) === o.idPlantilla && Number(c.DiaActual) === o.dia).forEach(c => mapa.set(Number(c.Bodega), c.NombreBodega || String(c.Bodega))); return [...mapa].map(([id,nombre]) => ({id,nombre})).sort((a,b) => a.nombre.localeCompare(b.nombre)); });

  ngOnInit(): void { this.configuracionApi.listar().subscribe({ next: r => { this.configuraciones.set(r.configuraciones); this.plantilla.set(this.plantillas()[0] || null); }, error: e => this.error.set(e.error?.msg || 'No fue posible cargar las configuraciones.') }); }
  cambiarEmpresa(id: number): void { this.empresa.set(Number(id)); this.plantilla.set(null); this.limpiarResultados(); queueMicrotask(() => this.plantilla.set(this.plantillas()[0] || null)); }
  buscar(): void { const p = this.plantilla(); if (!p || this.termino().trim().length < 2 || this.buscando()) { this.error.set('Escribe al menos 2 caracteres para buscar.'); return; } this.error.set(''); this.limpiarOperacion(); this.buscando.set(true); this.api.buscar(p,this.empresa(),this.termino()).pipe(finalize(() => this.buscando.set(false))).subscribe({ next: r => this.productos.set(r.productos), error: e => this.error.set(e.error?.msg || 'No fue posible buscar el producto.') }); }
  elegirOrigen(producto: ProductoUbicado, ubicacion: UbicacionProducto): void {
    this.error.set(''); this.idOrigenSolicitado.set(ubicacion.idConfiguracion);
    this.seleccionados.set(new Set([producto.item])); this.destinos.set([]);
    this.destino.set(null); this.resumenDestino.set(null); this.resumenOrigen.set(null); this.preview.set(null);
    this.cargarResumenOrigen(ubicacion.idConfiguracion);
    this.api.destinos(ubicacion.idConfiguracion).subscribe({
      next: r => { if (this.idOrigenSolicitado() !== ubicacion.idConfiguracion) return; this.origen.set(r.origen); this.destinos.set(r.destinos); this.bodegasSeleccionadas.set(new Set([r.origen.bodega])); },
      error: e => this.error.set(e.error?.msg || 'No fue posible consultar los destinos.')
    });
  }
  ubicacionesAgrupadas(producto: ProductoUbicado): Array<{ bodega: number; nombreBodega: string; ubicaciones: UbicacionProducto[] }> {
    const grupos = new Map<number, { bodega: number; nombreBodega: string; ubicaciones: UbicacionProducto[] }>();
    for (const ubicacion of producto.ubicaciones) {
      if (!grupos.has(ubicacion.bodega)) grupos.set(ubicacion.bodega, { bodega: ubicacion.bodega, nombreBodega: ubicacion.nombreBodega, ubicaciones: [] });
      grupos.get(ubicacion.bodega)!.ubicaciones.push(ubicacion);
    }
    return [...grupos.values()]
      .sort((a,b) => a.bodega - b.bodega)
      .map(grupo => ({ ...grupo, ubicaciones: [...grupo.ubicaciones].sort((a,b) => a.dia - b.dia || a.idConfiguracion - b.idConfiguracion) }));
  }
  private cargarResumenOrigen(id: number): void {
    const cache=this.cacheResumenes.get(id); if(cache){if(this.idOrigenSolicitado()===id)this.resumenOrigen.set(cache);return;}
    this.configuracionApi.obtener(id).subscribe({ next:r=>{this.cacheResumenes.set(id,r);if(this.idOrigenSolicitado()===id)this.resumenOrigen.set(r);}, error:e=>{if(this.idOrigenSolicitado()===id)this.error.set(e.error?.msg||'No fue posible consultar el resumen del origen.');} });
  }

  alternarItem(item: number): void { const s = new Set(this.seleccionados()); s.has(item) ? s.delete(item) : s.add(item); this.seleccionados.set(s); this.preview.set(null); }
  seleccionado(item: number): boolean { return this.seleccionados().has(item); }
  cambiarAccion(a: AccionProducto): void { this.accion.set(a); this.preview.set(null); if (a === 'quitar') this.resumenDestino.set(null); else if (this.destino()) this.cambiarDestino(this.destino()); }
  cambiarDestino(idConfiguracion: number | null): void {
    const id = Number(idConfiguracion) || null;
    this.destino.set(id);
    this.preview.set(null);
    this.resumenDestino.set(null);
    if (!id) return;
    const cache = this.cacheResumenes.get(id);
    if (cache) { this.resumenDestino.set(cache); return; }
    this.cargandoResumenDestino.set(true);
    this.configuracionApi.obtener(id).pipe(finalize(() => this.cargandoResumenDestino.set(false))).subscribe({
      next: respuesta => { this.cacheResumenes.set(id, respuesta); if (this.destino() === id) this.resumenDestino.set(respuesta); },
      error: error => this.error.set(error.error?.msg || 'No fue posible consultar el resumen del destino.')
    });
  }
  ventaBase(configuracion: ConfiguracionCompleta): string { return this.formatearReglas(configuracion.reglas.filter(regla => Boolean(regla.EsVenta))); }
  inicialBase(configuracion: ConfiguracionCompleta): string { const dias=configuracion.reglas.filter(regla=>Boolean(regla.EsInicial)).map(regla=>this.dias[Number(regla.DiaReferencia)]); return dias.length?dias.join(' + '):'Sin días iniciales'; }
  seguridadVisual(configuracion: ConfiguracionCompleta): string { return this.formatearReglas(configuracion.seguridades || []); }
  tiposVisuales(configuracion: ConfiguracionCompleta): Array<'A'|'B'|'C'> { return [...new Set(configuracion.tiposABC.map(tipo=>tipo.TipoABC))].sort(); }
  ventaFinal(configuracion: ConfiguracionCompleta,tipoABC:'A'|'B'|'C'): string { const reglas=new Map<number,{DiaReferencia:number;Porcentaje:number}>(); configuracion.reglas.filter(r=>Boolean(r.EsVenta)).forEach(r=>reglas.set(Number(r.DiaReferencia),{DiaReferencia:Number(r.DiaReferencia),Porcentaje:Number(r.Porcentaje)})); configuracion.tiposABC.filter(t=>t.TipoABC===tipoABC).forEach(t=>reglas.set(Number(t.DiaReferencia),{DiaReferencia:Number(t.DiaReferencia),Porcentaje:Number(t.Porcentaje)})); (configuracion.seguridades||[]).forEach(s=>{const dia=Number(s.DiaReferencia);reglas.set(dia,{DiaReferencia:dia,Porcentaje:Number(reglas.get(dia)?.Porcentaje||0)+Number(s.Porcentaje)});}); return this.formatearReglas([...reglas.values()]); }
  private formatearReglas(reglas:Array<{DiaReferencia:number;Porcentaje:number}>):string { if(!reglas.length)return 'Sin días configurados'; return [...reglas].sort((a,b)=>Number(a.DiaReferencia)-Number(b.DiaReferencia)).map(r=>`${this.dias[Number(r.DiaReferencia)]} ${Number.isInteger(Number(r.Porcentaje))?Number(r.Porcentaje).toFixed(0):Number(r.Porcentaje).toFixed(2)}%`).join(' + '); }

  cambiarAlcance(a: AlcanceProducto): void { this.alcance.set(a); this.preview.set(null); }
  alternarBodega(id: number): void { const s = new Set(this.bodegasSeleccionadas()); s.has(id) ? s.delete(id) : s.add(id); this.bodegasSeleccionadas.set(s); this.preview.set(null); }
  bodegaSeleccionada(id: number): boolean { return this.bodegasSeleccionadas().has(id); }
  preparar(): void { const payload = this.payload(); if (!payload) return; this.error.set(''); this.preparando.set(true); this.api.vistaPrevia(payload).pipe(finalize(() => this.preparando.set(false))).subscribe({ next: r => this.preview.set(r), error: e => this.error.set(e.error?.msg || 'No fue posible generar la vista previa.') }); }
  aplicar(): void { const payload = this.payload(); if (!payload || !this.preview()?.puedeAplicar || this.aplicando()) return; this.aplicando.set(true); this.api.aplicar(payload).pipe(finalize(() => this.aplicando.set(false))).subscribe({ next: r => { this.confirmacion.set({mensaje:r.msg,total:r.procesadas}); this.limpiarResultados(); }, error: e => { this.preview.set(null); this.error.set(e.error?.msg || 'No fue posible aplicar la corrección.'); } }); }
  cerrarConfirmacion(): void { this.confirmacion.set(null); }
  nombreEmpresa(id:number): string { return this.empresas.find(e => e.id === Number(id))?.nombre || String(id); }
  logout(): void { this.auth.logout(); void this.router.navigate(['/login']); }
  private payload(): MovimientoPayload | null { const o=this.origen(); const items=[...this.seleccionados()]; if(!o || !items.length){this.error.set('Selecciona el origen y al menos un producto.');return null;} if(this.accion()==='mover'&&!this.destino()){this.error.set('Selecciona la configuración destino.');return null;} if(this.alcance()==='seleccionadas'&&!this.bodegasSeleccionadas().size){this.error.set('Selecciona al menos una bodega.');return null;} return {idConfiguracionOrigen:o.idConfiguracion,idConfiguracionDestino:this.accion()==='mover'?this.destino():null,items,accion:this.accion(),alcance:this.alcance(),bodegas:[...this.bodegasSeleccionadas()]}; }
  private limpiarOperacion(): void { this.origen.set(null); this.idOrigenSolicitado.set(null); this.destinos.set([]); this.seleccionados.set(new Set()); this.destino.set(null); this.resumenDestino.set(null); this.resumenOrigen.set(null); this.preview.set(null); }
  public limpiarResultados(): void { this.productos.set([]); this.limpiarOperacion(); }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UbicacionProducto {
  idConfiguracion: number; idFamilia: number; bodega: number; nombreBodega: string;
  dia: number; frecuencia: string;
}
export interface ProductoUbicado {
  item: number; codigoBarra: string; descripcion: string; marca: string;
  pack: number | string | null; ubicaciones: UbicacionProducto[];
}
export interface ConfiguracionMovimiento {
  idConfiguracion: number; idFamilia: number; frecuencia: string; totalItems: number;
}
export interface OrigenMovimiento extends UbicacionProducto { idPlantilla: number; empresa: number; }
export type AccionProducto = 'mover' | 'quitar';
export type AlcanceProducto = 'configuracion' | 'seleccionadas' | 'familia';
export interface MovimientoPayload {
  idConfiguracionOrigen: number; idConfiguracionDestino: number | null;
  items: number[]; accion: AccionProducto; alcance: AlcanceProducto; bodegas: number[];
}
export interface OperacionMovimiento {
  item: number; bodega: number; idConfiguracionOrigen: number | null;
  idConfiguracionDestino: number | null;
  estado: 'listo' | 'ya_en_destino' | 'conflicto' | 'sin_origen' | 'sin_destino' | 'no_esta_en_origen';
  configuracionesConflicto?: number[];
}
export interface VistaPreviaMovimiento {
  ok: true; accion: AccionProducto; alcance: AlcanceProducto; operaciones: OperacionMovimiento[];
  resumen: { listos: number; yaEnDestino: number; conflictos: number; sinOrigen: number; sinDestino: number };
  advertencias: string[]; puedeAplicar: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProductosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/administracion-productos`;
  buscar(idPlantilla: number, empresa: number, termino: string): Observable<{ ok: true; productos: ProductoUbicado[]; totalCoincidencias: number }> {
    const params = new HttpParams().set('idPlantilla', idPlantilla).set('empresa', empresa).set('termino', termino);
    return this.http.get<{ ok: true; productos: ProductoUbicado[]; totalCoincidencias: number }>(`${this.url}/buscar`, { params });
  }
  destinos(idOrigen: number): Observable<{ ok: true; origen: OrigenMovimiento; destinos: ConfiguracionMovimiento[] }> {
    return this.http.get<{ ok: true; origen: OrigenMovimiento; destinos: ConfiguracionMovimiento[] }>(`${this.url}/configuraciones/${idOrigen}`);
  }
  vistaPrevia(payload: MovimientoPayload): Observable<VistaPreviaMovimiento> {
    return this.http.post<VistaPreviaMovimiento>(`${this.url}/vista-previa`, payload);
  }
  aplicar(payload: MovimientoPayload): Observable<{ ok: true; msg: string; procesadas: number }> {
    return this.http.post<{ ok: true; msg: string; procesadas: number }>(`${this.url}/aplicar`, payload);
  }
}

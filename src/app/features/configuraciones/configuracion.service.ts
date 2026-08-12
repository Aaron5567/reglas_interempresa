import { HttpClient, HttpParams } from '@angular/common/http';
export interface ConfiguracionCompleta {
  ok: true;
  encabezado: { IdConfiguracion: number; IdPlantilla: number; Empresa: number; Bodega: number; DiaActual: number; Frecuencia: string; Activo: number };
  reglas: Array<{ DiaReferencia: number; EsVenta: number; EsInicial: number; Porcentaje: number }>;
  detalles: Array<{ Item: number }>;
  tiposABC: Array<{ TipoABC: "A" | "B" | "C"; DiaReferencia: number; Porcentaje: number }>;
  seguridades: Array<{ IdSeguridad: number; DiaReferencia: number; Porcentaje: number; Activo: number }>;
}

import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ConfiguracionIdentica {
  idConfiguracion: number;
  idFamilia: number;
  totalItems: number;
  productosSeleccionados: number;
  productosYaIncluidos: number;
  productosNuevos: number;
  totalConfiguracionesFamilia: number;
  totalReplicas: number;
  idConfiguracionEditada?: number;
  replicasDependientes?: number;
}

export interface RespuestaGuardarConfiguracion {
  ok: true;
  msg: string;
  idConfiguracion: number;
  unido?: boolean;
  insertados?: number;
  configuracionesActualizadas?: number;
  consolidado?: boolean;
  idConfiguracionEliminada?: number;
}

export interface ConfiguracionResumen {

  IdConfiguracion: number;
  IdPlantilla: number;
  Empresa: number;
  Bodega: number;
  DiaActual: number;
  Frecuencia: string;
  Activo: number;
  FechaCreacion: string;
  TotalItems: number;
  TotalReglas: number;
  NombreBodega?: string;
  IdConfiguracionOrigen?: number | null;
}

export interface BodegaReplica extends Bodega {
  estado: 'origen' | 'replicada' | 'disponible';
  disabled: boolean;
  idConfiguracion: number | null;
}

export interface OpcionesReplica {
  ok: true;
  origen: ConfiguracionResumen & { IdConfiguracionOrigenRaiz: number };
  bodegas: BodegaReplica[];
}

export interface Bodega {
  idbodega: number;
  bodega: string;
  dbodega: number;
}

export interface ProductoPlantilla {
  item: number;
  codigoBarra: string;
  descripcion: string;
  marca: string;
  pack: number | string | null;
  estado: 'disponible' | 'seleccionado' | 'configurado';
  seleccionado: boolean;
  idConfiguracion: number | null;
}

export interface ReglaConfiguracion {
  diaReferencia: number;
  esVenta: boolean;
  esInicial: boolean;
  porcentaje: number;
}

export interface SeguridadConfiguracion {
  diaReferencia: number;
  porcentaje: number;
}

export interface TipoABC {
  tipoABC: 'A' | 'B' | 'C';
  diaReferencia: number;
  porcentaje: number;
}

export interface ConfiguracionPayload {
  encabezado: {
    idPlantilla: number;
    empresa: number;
    bodega: number;
    diaActual: number;
    frecuencia: string;
  };
  reglas: ReglaConfiguracion[];
  items: number[];
  seguridades: SeguridadConfiguracion[];
  tiposABC: TipoABC[];
}

@Injectable({ providedIn: 'root' })
export class ConfiguracionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}`;

  listarBodegas(): Observable<{ ok: true; bodegas: Bodega[] }> {
    return this.http.get<{ ok: true; bodegas: Bodega[] }>(`${this.url}/bodegas`);
  }

  listar(): Observable<{ ok: true; configuraciones: ConfiguracionResumen[] }> {
    return this.http.get<{ ok: true; configuraciones: ConfiguracionResumen[] }>(`${this.url}/configuraciones`);
  }

  opcionesReplica(id: number): Observable<OpcionesReplica> {
    return this.http.get<OpcionesReplica>(`${this.url}/configuraciones/${id}/replica-bodegas`);
  }

  replicar(id: number, bodegas: number[]): Observable<{ ok: true; msg: string; idConfiguracionOrigen: number; replicas: Array<{ idConfiguracion: number; bodega: number }> }> {
    return this.http.post<{ ok: true; msg: string; idConfiguracionOrigen: number; replicas: Array<{ idConfiguracion: number; bodega: number }> }>(
      `${this.url}/configuraciones/${id}/replicar`,
      { bodegas }
    );
  }

  obtener(id: number): Observable<ConfiguracionCompleta> {

    return this.http.get<ConfiguracionCompleta>(this.url + "/configuraciones/" + id);
  }

  actualizar(id: number, payload: ConfiguracionPayload): Observable<RespuestaGuardarConfiguracion> {
    return this.http.put<RespuestaGuardarConfiguracion>(this.url + "/configuraciones/" + id, payload);
  }

  consolidarEdicion(id: number, payload: ConfiguracionPayload): Observable<RespuestaGuardarConfiguracion> {
    return this.http.put<RespuestaGuardarConfiguracion>(this.url + "/configuraciones/" + id, {
      ...payload,
      confirmarConsolidacion: true
    });
  }

  productos(
    idPlantilla: number,
    empresa: number,
    bodega: number,
    dia: number,
    idConfiguracion = 0
  ): Observable<{ ok: true; productos: ProductoPlantilla[] }> {
    const params = new HttpParams()
      .set('empresa', empresa)
      .set('bodega', bodega)
      .set('dia', dia)
      .set('idConfiguracion', idConfiguracion);
    return this.http.get<{ ok: true; productos: ProductoPlantilla[] }>(
      `${this.url}/plantillas/${idPlantilla}/productos`,
      { params }
    );
  }

  crear(payload: ConfiguracionPayload): Observable<RespuestaGuardarConfiguracion> {
    return this.http.post<RespuestaGuardarConfiguracion>(`${this.url}/configuraciones`, payload);
  }

  unirIdentica(payload: ConfiguracionPayload, alcanceUnion: 'bodega' | 'familia'): Observable<RespuestaGuardarConfiguracion> {
    return this.http.post<RespuestaGuardarConfiguracion>(`${this.url}/configuraciones`, {
      ...payload,
      confirmarUnion: true,
      alcanceUnion
    });
  }

  eliminar(id: number): Observable<{ ok: true; msg: string }> {
    return this.http.delete<{ ok: true; msg: string }>(this.url + "/configuraciones/" + id);
  }

  cambiarEstado(id: number, activo: boolean): Observable<{ ok: true; msg: string }> {
    return this.http.patch<{ ok: true; msg: string }>(`${this.url}/configuraciones/${id}/estado`, { activo });
  }
}

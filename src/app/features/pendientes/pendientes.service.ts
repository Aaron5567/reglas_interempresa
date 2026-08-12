import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ConfiguracionCobertura {
  idConfiguracion: number;
  frecuencia: string;
  idFamilia: number;
  idConfiguracionOrigen: number | null;
  totalItems: number;
}

export interface CoberturaBodega {
  bodega: number;
  nombreBodega: string;
  totalPlantilla: number;
  configurados: number;
  pendientes: number;
  fueraPlantilla: number;
  duplicados: number;
  porcentaje: number;
  configuraciones: ConfiguracionCobertura[];
}

export interface CoberturaResponse {
  ok: true;
  idPlantilla: number;
  empresa: number;
  dia: number;
  totalPlantilla: number;
  bodegas: CoberturaBodega[];
  fechaConsulta: string;
}

export interface ProductoPendiente {
  item: number;
  codigoBarra: string;
  descripcion: string;
  marca: string;
  pack: number | string | null;
}

export interface DetallePendientesResponse {
  ok: true;
  contexto: { idPlantilla: number; empresa: number; bodega: number; dia: number; nombreBodega: string };
  totalPlantilla: number;
  configuraciones: ConfiguracionCobertura[];
  pendientes: ProductoPendiente[];
  duplicados: Array<{ item: number; producto: ProductoPendiente | null; configuraciones: number[] }>;
  fueraPlantilla: Array<{ item: number; configuraciones: number[] }>;
}

export interface DiaCoberturaSemanal {
  dia: number;
  configurados: number;
  sinAsignacion: number;
  porcentaje: number;
  configuraciones: number[];
}

export interface ProductoCoberturaSemanal extends ProductoPendiente {
  configuradoGlobal: boolean;
  dias: Array<{ dia: number; configuraciones: number[] }>;
}

export interface BodegaCoberturaSemanal {
  bodega: number;
  nombreBodega: string;
  totalPlantilla: number;
  configuradosGlobales: number;
  pendientesGlobales: number;
  porcentajeGlobal: number;
  fueraPlantilla: number;
  duplicadosDia: number;
  dias: DiaCoberturaSemanal[];
  productos: ProductoCoberturaSemanal[];
}

export interface CoberturaSemanalResponse {
  ok: true;
  idPlantilla: number;
  empresa: number;
  totalPlantilla: number;
  bodegas: BodegaCoberturaSemanal[];
  resumen: {
    bodegasAnalizadas: number;
    bodegasCompletas: number;
    pendientesGlobalesAcumulados: number;
    productosPendientesEnAlgunaBodega: number;
    productosConfiguradosEnEmpresa: number;
    productosSinConfiguracionEnEmpresa: number;
  };
  fechaConsulta: string;
}

export type AlcanceAsignacion = 'bodega' | 'seleccionadas' | 'todas';


export interface AsignacionPendientePayload {
  idPlantilla: number;
  empresa: number;
  bodega: number;
  dia: number;
  alcance: AlcanceAsignacion;
  bodegas: number[];
  asignaciones: Array<{ item: number; idConfiguracion: number }>;
}

export interface OperacionPendiente {
  item: number;
  descripcion: string;
  idFamilia: number;
  bodega: number;
  idConfiguracion: number | null;
  estado: 'pendiente' | 'ya_asignado' | 'conflicto' | 'sin_configuracion';
  configuracionesConflicto: number[];
}

export interface VistaPreviaResponse {
  ok: true;
  contexto: { idPlantilla: number; empresa: number; bodega: number; dia: number; alcance: AlcanceAsignacion };
  operaciones: OperacionPendiente[];
  resumen: { insertar: number; yaAsignados: number; conflictos: number; sinConfiguracion: number };
  puedeAplicar: boolean;
}

@Injectable({ providedIn: 'root' })
export class PendientesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/pendientes`;

  coberturaSemanal(idPlantilla: number, empresa: number): Observable<CoberturaSemanalResponse> {
    const params = new HttpParams().set('empresa', empresa);
    return this.http.get<CoberturaSemanalResponse>(`${this.url}/plantillas/${idPlantilla}/cobertura-semanal`, { params });
  }

  cobertura(idPlantilla: number, empresa: number, dia: number): Observable<CoberturaResponse> {

    const params = new HttpParams().set('empresa', empresa).set('dia', dia);
    return this.http.get<CoberturaResponse>(`${this.url}/plantillas/${idPlantilla}/cobertura`, { params });
  }

  detalle(idPlantilla: number, empresa: number, bodega: number, dia: number): Observable<DetallePendientesResponse> {
    const params = new HttpParams().set('empresa', empresa).set('dia', dia);
    return this.http.get<DetallePendientesResponse>(`${this.url}/plantillas/${idPlantilla}/bodegas/${bodega}`, { params });
  }

  vistaPrevia(payload: AsignacionPendientePayload): Observable<VistaPreviaResponse> {
    return this.http.post<VistaPreviaResponse>(`${this.url}/vista-previa`, payload);
  }

  aplicar(payload: AsignacionPendientePayload): Observable<{ ok: true; msg: string; insertados: number }> {
    return this.http.post<{ ok: true; msg: string; insertados: number }>(`${this.url}/aplicar`, payload);
  }
}

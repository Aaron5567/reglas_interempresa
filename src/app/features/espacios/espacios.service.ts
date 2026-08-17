import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProductoEspacio {
  item: number;
  codigoBarra: string;
  descripcion: string;
  marca: string;
  pack: number | string | null;
  espacioMinimo: number | null;
  espacioMaximo: number | null;
  configurado: boolean;
}

export interface EspacioGuardar {
  item: number;
  espacioMinimo: number;
  espacioMaximo: number;
}

export interface EspaciosPayload {
  idPlantilla: number;
  empresa: number;
  bodega: number;
  espacios: EspacioGuardar[];
}

@Injectable({ providedIn: 'root' })
export class EspaciosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/espacios`;

  productos(idPlantilla: number, empresa: number, bodega: number): Observable<{ ok: true; productos: ProductoEspacio[] }> {
    const params = new HttpParams().set('empresa', empresa).set('bodega', bodega);
    return this.http.get<{ ok: true; productos: ProductoEspacio[] }>(`${this.url}/plantillas/${idPlantilla}/productos`, { params });
  }

  guardar(payload: EspaciosPayload): Observable<{ ok: true; msg: string; procesados: number }> {
    return this.http.put<{ ok: true; msg: string; procesados: number }>(this.url, payload);
  }
}

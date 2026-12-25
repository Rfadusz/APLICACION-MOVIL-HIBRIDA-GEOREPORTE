import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, retry, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import { NominatimReverseDTO, OpenMeteoCurrentDTO, WeatherSnapshot } from '../models/report.model';

export interface EnrichedLocationResult {
  addressLabel: string;
  commune: string;
  weather?: WeatherSnapshot;
}

/**
 * Servicio dedicado al enriquecimiento automatico por coordenadas GPS:
 * - OpenStreetMap Nominatim (geocodificacion inversa: calle y comuna).
 * - Open-Meteo (temperatura, viento y condicion climatica actual).
 * Ejecuta ambas llamadas en paralelo con forkJoin, timeout, reintentos y tolerancia a fallos.
 */
@Injectable({ providedIn: 'root' })
export class LocationEnrichmentService {
  constructor(private readonly http: HttpClient) {}

  enrichCoordinates(lat: number, lon: number): Observable<EnrichedLocationResult> {
    const address$ = this.fetchReverseAddress(lat, lon);
    const weather$ = this.fetchCurrentWeather(lat, lon);

    return forkJoin({ address: address$, weather: weather$ }).pipe(
      map(({ address, weather }) => ({
        addressLabel: address.label,
        commune: address.commune,
        weather: weather ?? undefined
      }))
    );
  }

  private fetchReverseAddress(
    lat: number,
    lon: number
  ): Observable<{ label: string; commune: string }> {
    const params = new HttpParams()
      .set('format', 'jsonv2')
      .set('lat', lat.toString())
      .set('lon', lon.toString())
      .set('accept-language', 'es');

    return this.http
      .get<NominatimReverseDTO>(environment.nominatimReverseUrl, { params })
      .pipe(
        timeout(environment.httpTimeoutMs),
        retry({ count: 1, delay: 800 }),
        map((dto) => {
          const addr = dto.address;
          const street = [addr?.road, addr?.house_number].filter(Boolean).join(' ');
          const commune =
            addr?.suburb ||
            addr?.neighbourhood ||
            addr?.city_district ||
            addr?.municipality ||
            addr?.city ||
            addr?.town ||
            'Sector urbano';
          const label = street
            ? `${street}, ${commune}`
            : dto.display_name?.split(',').slice(0, 2).join(', ') ||
              `Coord. ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
          return { label, commune };
        }),
        catchError(() =>
          of({
            label: `Ubicacion GPS (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
            commune: 'Sin direccion remota'
          })
        )
      );
  }

  private fetchCurrentWeather(lat: number, lon: number): Observable<WeatherSnapshot | null> {
    const params = new HttpParams()
      .set('latitude', lat.toString())
      .set('longitude', lon.toString())
      .set('current', 'temperature_2m,weather_code,wind_speed_10m')
      .set('timezone', 'auto');

    return this.http.get<OpenMeteoCurrentDTO>(environment.openMeteoUrl, { params }).pipe(
      timeout(environment.httpTimeoutMs),
      retry({ count: 1, delay: 800 }),
      map((dto) => {
        if (!dto.current) return null;
        return {
          temperatureC: Math.round(dto.current.temperature_2m),
          windSpeedKmh: Math.round(dto.current.wind_speed_10m),
          weatherCode: dto.current.weather_code,
          description: this.describeWmoCode(dto.current.weather_code)
        };
      }),
      catchError(() => of(null))
    );
  }

  private describeWmoCode(code: number): string {
    if (code === 0) return 'Despejado';
    if (code <= 3) return 'Parcialmente nublado';
    if (code <= 48) return 'Niebla o bruma';
    if (code <= 57) return 'Llovizna';
    if (code <= 67) return 'Lluvia';
    if (code <= 77) return 'Nieve o aguanieve';
    if (code <= 82) return 'Chubascos';
    return 'Tormenta';
  }
}

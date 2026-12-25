import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { NetworkMetricsService } from '../services/network-metrics.service';

/**
 * Interceptor HTTP funcional (Patron Chain of Responsibility / Middleware):
 * 1. Adjunta cabeceras estandar a las solicitudes salientes.
 * 2. Mide la latencia real (ms) de cada llamada a APIs externas.
 * 3. Normaliza el manejo global de errores HTTP (4xx / 5xx / sin red).
 */
export const apiMonitorInterceptor: HttpInterceptorFn = (req, next) => {
  const metrics = inject(NetworkMetricsService);
  const startedAt = performance.now();

  // Evitar cabeceras personalizadas en Nominatim/Open-Meteo para no disparar preflight CORS innecesario
  const isExternalPublicGeoApi =
    req.url.includes('nominatim.openstreetmap.org') || req.url.includes('api.open-meteo.com');

  const requestToSend = isExternalPublicGeoApi
    ? req
    : req.clone({
        setHeaders: {
          Accept: 'application/json'
        }
      });

  return next(requestToSend).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) {
        const durationMs = Math.round(performance.now() - startedAt);
        metrics.record({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          method: req.method,
          url: req.url,
          status: event.status,
          durationMs,
          timestamp: new Date().toLocaleTimeString(),
          ok: true
        });
      }
    }),
    catchError((error: HttpErrorResponse) => {
      const durationMs = Math.round(performance.now() - startedAt);
      metrics.record({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        method: req.method,
        url: req.url,
        status: error.status || 0,
        durationMs,
        timestamp: new Date().toLocaleTimeString(),
        ok: false
      });

      const friendlyMessage =
        error.status === 0
          ? 'Sin conexion con el servidor externo.'
          : error.status >= 500
          ? `Error interno del servidor remoto (HTTP ${error.status}).`
          : `Error en la solicitud remota (HTTP ${error.status}).`;

      return throwError(() => new Error(friendlyMessage));
    })
  );
};

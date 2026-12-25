import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { HttpMetricLog } from '../models/report.model';

/**
 * Servicio Singleton que registra latencias y estados HTTP medidos por el interceptor.
 * Permite auditar en vivo el rendimiento de red desde la vista Resumen y DevTools.
 */
@Injectable({ providedIn: 'root' })
export class NetworkMetricsService {
  private readonly logsSubject = new BehaviorSubject<HttpMetricLog[]>([]);
  readonly logs$ = this.logsSubject.asObservable();

  record(log: HttpMetricLog): void {
    const updated = [log, ...this.logsSubject.value].slice(0, 15);
    this.logsSubject.next(updated);
  }

  getAverageLatencyMs(): number {
    const items = this.logsSubject.value;
    if (items.length === 0) return 0;
    const sum = items.reduce((acc, item) => acc + item.durationMs, 0);
    return Math.round(sum / items.length);
  }

  clear(): void {
    this.logsSubject.next([]);
  }
}

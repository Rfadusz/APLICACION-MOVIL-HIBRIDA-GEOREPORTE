import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  BehaviorSubject,
  Observable,
  catchError,
  distinctUntilChanged,
  firstValueFrom,
  map,
  retry,
  timeout
} from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CreateReportDTO,
  GeoReport,
  PendingSyncOperation,
  RemotePostDTO,
  ReportCategory,
  ReportPriority,
  ReportStatus
} from '../models/report.model';
import { OfflineStorageService } from './offline-storage.service';
import { PeripheralsService } from './peripherals.service';

export interface SaveReportResult {
  report: GeoReport;
  savedOffline: boolean;
}

/**
 * Servicio central de datos (Patron Singleton + Observer RxJS + Offline-First):
 * - Integra operaciones CRUD (GET, POST, PUT/PATCH, DELETE) contra API REST externa.
 * - Mantiene estado reactivo con BehaviorSubject y cache instantaneo en @capacitor/preferences.
 * - Encola mutaciones sin conexion y sincroniza automaticamente al recuperar red.
 */
@Injectable({ providedIn: 'root' })
export class ReportApiService {
  private readonly reportsSubject = new BehaviorSubject<GeoReport[]>([]);
  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private readonly syncingSubject = new BehaviorSubject<boolean>(false);
  private readonly pendingCountSubject = new BehaviorSubject<number>(0);
  private readonly lastSyncSubject = new BehaviorSubject<string | null>(null);
  private readonly activeStatusFilterSubject = new BehaviorSubject<ReportStatus | 'Todos'>('Todos');

  readonly reports$ = this.reportsSubject.asObservable();
  readonly loading$ = this.loadingSubject.asObservable();
  readonly syncing$ = this.syncingSubject.asObservable();
  readonly pendingCount$ = this.pendingCountSubject.asObservable();
  readonly lastSync$ = this.lastSyncSubject.asObservable();
  readonly activeStatusFilter$ = this.activeStatusFilterSubject.asObservable();

  private initialized = false;

  constructor(
    private readonly http: HttpClient,
    private readonly storage: OfflineStorageService,
    private readonly peripherals: PeripheralsService
  ) {
    // Sincronizacion automatica al recuperar conectividad
    this.peripherals.online$.pipe(distinctUntilChanged()).subscribe((online) => {
      if (online && this.initialized && this.pendingCountSubject.value > 0) {
        void this.syncPendingQueue();
      }
    });
  }

  setStatusFilter(status: ReportStatus | 'Todos'): void {
    this.activeStatusFilterSubject.next(status);
  }

  getReportById(id: string): GeoReport | undefined {
    return this.reportsSubject.value.find((r) => r.id === id);
  }

  async initialize(forceRemote = false): Promise<void> {
    // 1. Mostrar inmediatamente el cache local (rendimiento percibido instantaneo)
    const cached = await this.storage.loadReportsCache();
    const queue = await this.storage.getSyncQueue();
    const lastSync = await this.storage.getLastSyncTimestamp();

    this.pendingCountSubject.next(queue.length);
    this.lastSyncSubject.next(lastSync);

    if (cached.length > 0) {
      this.reportsSubject.next(cached);
    }

    this.initialized = true;

    // 2. Si hay conexion y no hay cache o se fuerza refresco, sincronizar contra API REST
    if (this.peripherals.isOnline && (cached.length === 0 || forceRemote)) {
      await this.refreshFromApi();
    }
  }

  async refreshFromApi(): Promise<void> {
    if (!this.peripherals.isOnline) {
      return;
    }

    this.loadingSubject.next(true);
    try {
      const params = new HttpParams().set('_limit', '6');
      const remotePosts = await firstValueFrom(
        this.http
          .get<RemotePostDTO[]>(environment.reportsApiUrl, { params })
          .pipe(
            timeout(environment.httpTimeoutMs),
            retry({ count: environment.httpRetryCount, delay: 900 })
          )
      );

      const mappedRemote = remotePosts.map((post, idx) => this.mapRemotePostToUrbanReport(post, idx));
      const localReports = this.reportsSubject.value;

      // Conservar reportes creados/modificados localmente por el usuario y fusionar sin duplicar
      const userCreated = localReports.filter((r) => r.id.startsWith('local-'));
      const mergedRemote = mappedRemote.map((remoteItem) => {
        const existingLocal = localReports.find((l) => l.id === remoteItem.id);
        return existingLocal ?? remoteItem;
      });

      const merged = [...userCreated, ...mergedRemote];
      this.reportsSubject.next(merged);
      await this.storage.saveReportsCache(merged);

      const nowIso = new Date().toISOString();
      await this.storage.saveLastSyncTimestamp(nowIso);
      this.lastSyncSubject.next(nowIso);
    } finally {
      this.loadingSubject.next(false);
    }
  }

  async createReport(dto: CreateReportDTO): Promise<SaveReportResult> {
    const now = new Date().toISOString();
    const newReport: GeoReport = {
      id: `local-${Date.now()}`,
      title: dto.title.trim(),
      description: dto.description.trim(),
      category: dto.category,
      priority: dto.priority,
      status: 'Pendiente',
      photoDataUrl: dto.photoDataUrl || 'assets/placeholder-report.svg',
      location: dto.location,
      weather: dto.weather,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'pending'
    };

    if (this.peripherals.isOnline) {
      try {
        const remoteResp = await firstValueFrom(
          this.postReportToApi(newReport)
        );
        newReport.remoteId = remoteResp.id ?? Math.floor(Math.random() * 900 + 101);
        newReport.syncStatus = 'synced';
        await this.prependAndPersist(newReport);
        await this.updateLastSync();
        return { report: newReport, savedOffline: false };
      } catch {
        // Fallback offline si el servidor remoto falla o hay timeout
      }
    }

    await this.prependAndPersist(newReport);
    await this.enqueue({
      opId: `op-${Date.now()}`,
      type: 'CREATE',
      reportId: newReport.id,
      payload: newReport,
      createdAt: now
    });
    return { report: newReport, savedOffline: true };
  }

  async updateReport(id: string, partial: Partial<GeoReport>): Promise<SaveReportResult> {
    const current = this.getReportById(id);
    if (!current) {
      throw new Error('El reporte solicitado no existe.');
    }

    const updated: GeoReport = {
      ...current,
      ...partial,
      id: current.id,
      updatedAt: new Date().toISOString(),
      syncStatus: 'pending'
    };

    if (this.peripherals.isOnline) {
      try {
        await firstValueFrom(this.putReportToApi(updated));
        updated.syncStatus = 'synced';
        await this.replaceAndPersist(updated);
        await this.updateLastSync();
        return { report: updated, savedOffline: false };
      } catch {
        // Encola actualizacion si falla la red
      }
    }

    await this.replaceAndPersist(updated);
    await this.enqueue({
      opId: `op-${Date.now()}`,
      type: 'UPDATE',
      reportId: updated.id,
      payload: updated,
      createdAt: updated.updatedAt
    });
    return { report: updated, savedOffline: true };
  }

  async deleteReport(id: string): Promise<{ deletedOffline: boolean }> {
    const current = this.getReportById(id);
    const filtered = this.reportsSubject.value.filter((r) => r.id !== id);
    this.reportsSubject.next(filtered);
    await this.storage.saveReportsCache(filtered);

    if (this.peripherals.isOnline) {
      try {
        const remoteId = current?.remoteId ?? 1;
        await firstValueFrom(
          this.http.delete(`${environment.reportsApiUrl}/${remoteId}`).pipe(
            timeout(environment.httpTimeoutMs),
            retry({ count: 1, delay: 700 })
          )
        );
        await this.updateLastSync();
        return { deletedOffline: false };
      } catch {
        // Si falla la red, queda pendiente en cola
      }
    }

    await this.enqueue({
      opId: `op-${Date.now()}`,
      type: 'DELETE',
      reportId: id,
      payload: current,
      createdAt: new Date().toISOString()
    });
    return { deletedOffline: true };
  }

  async syncPendingQueue(): Promise<{ syncedCount: number; remainingCount: number }> {
    if (!this.peripherals.isOnline || this.syncingSubject.value) {
      return { syncedCount: 0, remainingCount: this.pendingCountSubject.value };
    }

    const queue = await this.storage.getSyncQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }

    this.syncingSubject.next(true);
    const remaining: PendingSyncOperation[] = [];
    let syncedCount = 0;

    try {
      for (const op of queue) {
        try {
          if (op.type === 'CREATE' && op.payload) {
            const resp = await firstValueFrom(this.postReportToApi(op.payload));
            await this.markReportSynced(op.reportId, resp.id);
          } else if (op.type === 'UPDATE' && op.payload) {
            await firstValueFrom(this.putReportToApi(op.payload));
            await this.markReportSynced(op.reportId, op.payload.remoteId);
          } else if (op.type === 'DELETE') {
            const remoteId = op.payload?.remoteId ?? 1;
            await firstValueFrom(
              this.http.delete(`${environment.reportsApiUrl}/${remoteId}`).pipe(
                timeout(environment.httpTimeoutMs)
              )
            );
          }
          syncedCount++;
        } catch {
          remaining.push(op);
        }
      }

      await this.storage.saveSyncQueue(remaining);
      this.pendingCountSubject.next(remaining.length);

      if (syncedCount > 0) {
        await this.updateLastSync();
      }
      return { syncedCount, remainingCount: remaining.length };
    } finally {
      this.syncingSubject.next(false);
    }
  }

  async clearLocalCacheAndReload(): Promise<void> {
    await this.storage.clearAll();
    this.reportsSubject.next([]);
    this.pendingCountSubject.next(0);
    this.lastSyncSubject.next(null);
    if (this.peripherals.isOnline) {
      await this.refreshFromApi();
    }
  }

  private postReportToApi(report: GeoReport): Observable<RemotePostDTO> {
    const payload: RemotePostDTO = {
      userId: 1,
      title: `[${report.category}] ${report.title}`,
      body: JSON.stringify({
        description: report.description,
        priority: report.priority,
        status: report.status,
        location: report.location,
        weather: report.weather
      })
    };
    return this.http.post<RemotePostDTO>(environment.reportsApiUrl, payload).pipe(
      timeout(environment.httpTimeoutMs),
      retry({ count: environment.httpRetryCount, delay: 900 })
    );
  }

  private putReportToApi(report: GeoReport): Observable<RemotePostDTO> {
    const remoteId = report.remoteId && report.remoteId <= 100 ? report.remoteId : 1;
    const payload: RemotePostDTO = {
      id: remoteId,
      userId: 1,
      title: `[${report.category}] ${report.title}`,
      body: JSON.stringify({
        description: report.description,
        priority: report.priority,
        status: report.status,
        location: report.location
      })
    };
    return this.http.put<RemotePostDTO>(`${environment.reportsApiUrl}/${remoteId}`, payload).pipe(
      timeout(environment.httpTimeoutMs),
      retry({ count: 1, delay: 800 }),
      catchError((err) => {
        throw err;
      })
    );
  }

  private async prependAndPersist(report: GeoReport): Promise<void> {
    const updated = [report, ...this.reportsSubject.value];
    this.reportsSubject.next(updated);
    await this.storage.saveReportsCache(updated);
  }

  private async replaceAndPersist(report: GeoReport): Promise<void> {
    const updated = this.reportsSubject.value.map((item) => (item.id === report.id ? report : item));
    this.reportsSubject.next(updated);
    await this.storage.saveReportsCache(updated);
  }

  private async markReportSynced(reportId: string, remoteId?: number): Promise<void> {
    const updated = this.reportsSubject.value.map((item) =>
      item.id === reportId
        ? { ...item, remoteId: remoteId ?? item.remoteId, syncStatus: 'synced' as const }
        : item
    );
    this.reportsSubject.next(updated);
    await this.storage.saveReportsCache(updated);
  }

  private async enqueue(op: PendingSyncOperation): Promise<void> {
    const updatedQueue = await this.storage.enqueueOperation(op);
    this.pendingCountSubject.next(updatedQueue.length);
  }

  private async updateLastSync(): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.storage.saveLastSyncTimestamp(nowIso);
    this.lastSyncSubject.next(nowIso);
  }

  /**
   * Adapta registros provenientes del endpoint REST publico (JSONPlaceholder)
   * a incidencias urbanas estructuradas del dominio GeoReporte.
   */
  private mapRemotePostToUrbanReport(post: RemotePostDTO, index: number): GeoReport {
    const presets: Array<{
      title: string;
      description: string;
      category: ReportCategory;
      priority: ReportPriority;
      status: ReportStatus;
      lat: number;
      lon: number;
      address: string;
      commune: string;
      temp: number;
      weather: string;
    }> = [
      {
        title: 'Bache profundo en pista derecha',
        description: 'Hundimiento de asfalto de 45 cm junto al paradero, riesgo para ciclistas y transporte publico.',
        category: 'Bache en calzada',
        priority: 'Alta',
        status: 'Pendiente',
        lat: -33.5228,
        lon: -70.5982,
        address: 'Av. Vicuna Mackenna 7110, La Florida',
        commune: 'La Florida',
        temp: 24,
        weather: 'Despejado'
      },
      {
        title: 'Luminaria peatonal intermitente',
        description: 'Poste numero 142 parpadea y permanece apagado durante la noche frente a la plaza vecinal.',
        category: 'Luminaria apagada',
        priority: 'Media',
        status: 'En revision',
        lat: -33.5165,
        lon: -70.6054,
        address: 'Av. Walker Martinez 1420, La Florida',
        commune: 'La Florida',
        temp: 22,
        weather: 'Parcialmente nublado'
      },
      {
        title: 'Acumulacion de escombros en esquina',
        description: 'Microbasural con restos de madera y bolsas obstruye parcialmente la vereda norte.',
        category: 'Microbasural',
        priority: 'Alta',
        status: 'Pendiente',
        lat: -33.5304,
        lon: -70.5901,
        address: 'Av. La Florida 8950, La Florida',
        commune: 'La Florida',
        temp: 25,
        weather: 'Despejado'
      },
      {
        title: 'Senal Pare doblada tras colision',
        description: 'La senaletica de transito quedo inclinada sin visibilidad clara para vehiculos que ingresan.',
        category: 'Senaletica danada',
        priority: 'Alta',
        status: 'En revision',
        lat: -33.5102,
        lon: -70.5889,
        address: 'Av. Rojas Magallanes 1850, La Florida',
        commune: 'La Florida',
        temp: 23,
        weather: 'Despejado'
      },
      {
        title: 'Filtracion en grifo municipal',
        description: 'Perdida constante de agua potable desde la base del grifo generando pozas en el cruce.',
        category: 'Fuga de agua',
        priority: 'Media',
        status: 'Resuelto',
        lat: -33.5251,
        lon: -70.6118,
        address: 'Av. Froilan Roa 6300, La Florida',
        commune: 'La Florida',
        temp: 21,
        weather: 'Parcialmente nublado'
      },
      {
        title: 'Tapa de camara desnivelada',
        description: 'Tapa metalica suelta produce ruido fuerte y golpe en suspension al paso de vehiculos.',
        category: 'Bache en calzada',
        priority: 'Baja',
        status: 'Resuelto',
        lat: -33.5194,
        lon: -70.5947,
        address: 'Av. Trinidad 540, La Florida',
        commune: 'La Florida',
        temp: 20,
        weather: 'Despejado'
      }
    ];

    const preset = presets[index % presets.length];
    const baseDate = new Date(Date.now() - (index + 1) * 3600 * 1000 * 6).toISOString();

    return {
      id: `remote-${post.id ?? index + 1}`,
      remoteId: post.id ?? index + 1,
      title: preset.title,
      description: preset.description,
      category: preset.category,
      priority: preset.priority,
      status: preset.status,
      photoDataUrl: 'assets/placeholder-report.svg',
      location: {
        latitude: preset.lat,
        longitude: preset.lon,
        accuracy: 12,
        addressLabel: preset.address,
        commune: preset.commune
      },
      weather: {
        temperatureC: preset.temp,
        windSpeedKmh: 9,
        weatherCode: 0,
        description: preset.weather
      },
      createdAt: baseDate,
      updatedAt: baseDate,
      syncStatus: 'synced'
    };
  }
}

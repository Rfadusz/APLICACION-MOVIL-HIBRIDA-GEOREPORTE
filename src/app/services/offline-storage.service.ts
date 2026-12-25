import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { GeoReport, PendingSyncOperation } from '../models/report.model';

const REPORTS_CACHE_KEY = 'georeporte_reports_cache_v1';
const SYNC_QUEUE_KEY = 'georeporte_sync_queue_v1';
const LAST_SYNC_KEY = 'georeporte_last_sync_v1';

/**
 * Servicio Singleton de persistencia local offline-first sobre @capacitor/preferences.
 * Almacena el cache de reportes y la cola de operaciones pendientes de sincronizacion.
 */
@Injectable({ providedIn: 'root' })
export class OfflineStorageService {
  async saveReportsCache(reports: GeoReport[]): Promise<void> {
    await Preferences.set({
      key: REPORTS_CACHE_KEY,
      value: JSON.stringify(reports)
    });
  }

  async loadReportsCache(): Promise<GeoReport[]> {
    const { value } = await Preferences.get({ key: REPORTS_CACHE_KEY });
    if (!value) return [];
    try {
      return JSON.parse(value) as GeoReport[];
    } catch {
      return [];
    }
  }

  async getSyncQueue(): Promise<PendingSyncOperation[]> {
    const { value } = await Preferences.get({ key: SYNC_QUEUE_KEY });
    if (!value) return [];
    try {
      return JSON.parse(value) as PendingSyncOperation[];
    } catch {
      return [];
    }
  }

  async saveSyncQueue(queue: PendingSyncOperation[]): Promise<void> {
    await Preferences.set({
      key: SYNC_QUEUE_KEY,
      value: JSON.stringify(queue)
    });
  }

  async enqueueOperation(op: PendingSyncOperation): Promise<PendingSyncOperation[]> {
    const queue = await this.getSyncQueue();
    const updated = [...queue, op];
    await this.saveSyncQueue(updated);
    return updated;
  }

  async saveLastSyncTimestamp(isoDate: string): Promise<void> {
    await Preferences.set({ key: LAST_SYNC_KEY, value: isoDate });
  }

  async getLastSyncTimestamp(): Promise<string | null> {
    const { value } = await Preferences.get({ key: LAST_SYNC_KEY });
    return value;
  }

  async clearAll(): Promise<void> {
    await Preferences.remove({ key: REPORTS_CACHE_KEY });
    await Preferences.remove({ key: SYNC_QUEUE_KEY });
    await Preferences.remove({ key: LAST_SYNC_KEY });
  }
}

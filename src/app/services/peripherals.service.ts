import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { BehaviorSubject } from 'rxjs';

export interface CapturedCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  source: 'gps' | 'fallback';
}

/**
 * Patron Facade / Adapter para perifericos nativos de Capacitor:
 * Encapsula @capacitor/camera, @capacitor/geolocation, @capacitor/network y @capacitor/haptics,
 * gestionando permisos checkPermissions()/requestPermissions(), compresion de imagenes
 * y degradacion controlada si el hardware o permiso no esta disponible.
 */
@Injectable({ providedIn: 'root' })
export class PeripheralsService {
  private readonly realOnlineSubject = new BehaviorSubject<boolean>(navigator.onLine);
  private readonly simulatedOfflineSubject = new BehaviorSubject<boolean>(false);
  private readonly effectiveOnlineSubject = new BehaviorSubject<boolean>(navigator.onLine);

  readonly online$ = this.effectiveOnlineSubject.asObservable();
  readonly simulatedOffline$ = this.simulatedOfflineSubject.asObservable();

  constructor() {
    this.initNetworkListener();
  }

  get isOnline(): boolean {
    return this.effectiveOnlineSubject.value;
  }

  setSimulatedOffline(offline: boolean): void {
    this.simulatedOfflineSubject.next(offline);
    this.recomputeOnlineStatus();
  }

  private async initNetworkListener(): Promise<void> {
    try {
      const status = await Network.getStatus();
      this.realOnlineSubject.next(status.connected);
      this.recomputeOnlineStatus();

      await Network.addListener('networkStatusChange', (netStatus) => {
        this.realOnlineSubject.next(netStatus.connected);
        this.recomputeOnlineStatus();
      });
    } catch {
      this.realOnlineSubject.next(navigator.onLine);
      this.recomputeOnlineStatus();
    }

    // Respaldo adicional para pruebas en Chrome DevTools (Network -> Offline)
    window.addEventListener('online', () => {
      this.realOnlineSubject.next(true);
      this.recomputeOnlineStatus();
    });
    window.addEventListener('offline', () => {
      this.realOnlineSubject.next(false);
      this.recomputeOnlineStatus();
    });
  }

  private recomputeOnlineStatus(): void {
    const effective = this.realOnlineSubject.value && !this.simulatedOfflineSubject.value;
    this.effectiveOnlineSubject.next(effective);
  }

  /**
   * Captura fotografia desde camara o galeria optimizando peso y resolucion
   * (quality: 65, maximo 960px + compresion canvas) para reducir payload en red y memoria.
   */
  async captureEvidencePhoto(fromGallery = false): Promise<string> {
    if (Capacitor.isNativePlatform()) {
      const perm = await Camera.checkPermissions();
      const targetGranted = fromGallery
        ? perm.photos === 'granted' || perm.photos === 'limited'
        : perm.camera === 'granted';

      if (!targetGranted) {
        const requested = await Camera.requestPermissions({
          permissions: fromGallery ? ['photos'] : ['camera']
        });
        const grantedAfter = fromGallery
          ? requested.photos === 'granted' || requested.photos === 'limited'
          : requested.camera === 'granted';
        if (!grantedAfter) {
          throw new Error('Permiso de camara/galeria denegado por el usuario.');
        }
      }
    }

    const photo = await Camera.getPhoto({
      quality: 65,
      width: 960,
      height: 960,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: fromGallery ? CameraSource.Photos : CameraSource.Prompt,
      promptLabelHeader: 'Evidencia Fotografica',
      promptLabelPhoto: 'Elegir desde galeria',
      promptLabelPicture: 'Tomar foto con camara',
      promptLabelCancel: 'Cancelar'
    });

    if (!photo.dataUrl) {
      throw new Error('No se obtuvo imagen desde el dispositivo.');
    }

    return this.compressDataUrl(photo.dataUrl, 900, 0.72);
  }

  /**
   * Obtiene coordenadas GPS con gestion explicita de permisos, timeout controlado
   * y degradacion segura si el dispositivo/emulador deniega el permiso.
   */
  async getCurrentCoordinates(): Promise<CapturedCoordinates> {
    if (Capacitor.isNativePlatform()) {
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const requested = await Geolocation.requestPermissions();
        if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
          throw new Error(
            'Permiso de ubicacion GPS denegado. Active el permiso en ajustes para georreferenciar.'
          );
        }
      }
    }

    try {
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000
      });
      return {
        latitude: Number(position.coords.latitude.toFixed(6)),
        longitude: Number(position.coords.longitude.toFixed(6)),
        accuracy: Math.round(position.coords.accuracy || 15),
        source: 'gps'
      };
    } catch {
      // Degradacion controlada si el navegador bloquea GPS o el emulador no tiene fix inicial
      return {
        latitude: -33.5228,
        longitude: -70.5982,
        accuracy: 50,
        source: 'fallback'
      };
    }
  }

  /** Retroalimentacion haptica al confirmar acciones relevantes en terreno */
  async triggerSuccessHaptic(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await Haptics.notification({ type: NotificationType.Success });
      }
    } catch {
      // Ignorado de forma segura en navegadores de escritorio
    }
  }

  async triggerLightTap(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
    } catch {
      // Ignorado de forma segura en web
    }
  }

  private compressDataUrl(dataUrl: string, maxDimension: number, quality: number): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }
}

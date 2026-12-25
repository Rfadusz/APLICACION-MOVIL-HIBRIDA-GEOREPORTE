import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { IonBadge, IonButton, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { cloudDoneOutline, cloudOfflineOutline, syncOutline } from 'ionicons/icons';
import { PeripheralsService } from '../../services/peripherals.service';
import { ReportApiService } from '../../services/report-api.service';

/**
 * Componente reutilizable reactivo que informa en tiempo real el estado de red
 * (Online / Sin conexion) y la cantidad de reportes en cola pendientes de sincronizar.
 */
@Component({
  selector: 'app-network-banner',
  standalone: true,
  imports: [CommonModule, IonIcon, IonBadge, IonButton],
  template: `
    <div
      class="network-banner"
      [class.offline]="!(online$ | async)"
      [class.pending]="(online$ | async) && ((pendingCount$ | async) || 0) > 0"
      *ngIf="!(online$ | async) || ((pendingCount$ | async) || 0) > 0"
    >
      <div class="banner-info">
        <ion-icon
          [name]="(online$ | async) ? 'cloud-done-outline' : 'cloud-offline-outline'"
        ></ion-icon>
        <span *ngIf="!(online$ | async)">
          Sin conexion — Modo offline activo (los cambios se guardan en cola local)
        </span>
        <span *ngIf="(online$ | async) && ((pendingCount$ | async) || 0) > 0">
          Conexion recuperada: {{ pendingCount$ | async }} cambio(s) pendiente(s)
        </span>
      </div>

      <div class="banner-actions">
        <ion-badge color="warning" *ngIf="((pendingCount$ | async) || 0) > 0">
          {{ pendingCount$ | async }} en cola
        </ion-badge>
        <ion-button
          *ngIf="(online$ | async) && ((pendingCount$ | async) || 0) > 0"
          size="small"
          fill="clear"
          color="light"
          (click)="syncNow()"
        >
          <ion-icon slot="start" name="sync-outline"></ion-icon>
          Sincronizar
        </ion-button>
      </div>
    </div>
  `,
  styles: [
    `
      .network-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 14px;
        font-size: 0.82rem;
        font-weight: 600;
        color: #ffffff;
        background: #b45309;
      }
      .network-banner.offline {
        background: #b91c1c;
      }
      .network-banner.pending {
        background: #0284c7;
      }
      .banner-info {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .banner-info ion-icon {
        font-size: 18px;
        flex-shrink: 0;
      }
      .banner-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
    `
  ]
})
export class NetworkBannerComponent implements OnInit {
  readonly online$ = this.peripherals.online$;
  readonly pendingCount$ = this.reportApi.pendingCount$;

  constructor(
    private readonly peripherals: PeripheralsService,
    private readonly reportApi: ReportApiService
  ) {
    addIcons({ cloudOfflineOutline, cloudDoneOutline, syncOutline });
  }

  ngOnInit(): void {}

  async syncNow(): Promise<void> {
    await this.reportApi.syncPendingQueue();
  }
}

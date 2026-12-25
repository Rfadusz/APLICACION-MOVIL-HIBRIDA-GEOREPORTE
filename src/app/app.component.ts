import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonApp,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonMenu,
  IonMenuToggle,
  IonRouterOutlet,
  IonTitle,
  IonToggle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  checkmarkCircleOutline,
  cloudOfflineOutline,
  constructOutline,
  listOutline,
  syncOutline,
  trashOutline,
  warningOutline,
  wifiOutline
} from 'ionicons/icons';
import { ReportStatus } from './models/report.model';
import { PeripheralsService } from './services/peripherals.service';
import { ReportApiService } from './services/report-api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    IonApp,
    IonMenu,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonIcon,
    IonLabel,
    IonMenuToggle,
    IonRouterOutlet,
    IonChip,
    IonToggle
  ],
  templateUrl: './app.component.html',
  styles: [
    `
      .menu-status-box {
        padding: 16px;
        background: #0f172a;
        color: #f8fafc;
      }
      .menu-sync-meta {
        margin: 6px 0 0;
        font-size: 0.82rem;
        color: #cbd5e1;
      }
    `
  ]
})
export class AppComponent implements OnInit {
  readonly online$ = this.peripherals.online$;
  readonly simulatedOffline$ = this.peripherals.simulatedOffline$;
  readonly pendingCount$ = this.reportApi.pendingCount$;
  readonly lastSync$ = this.reportApi.lastSync$;

  constructor(
    private readonly reportApi: ReportApiService,
    private readonly peripherals: PeripheralsService,
    private readonly router: Router,
    private readonly toastCtrl: ToastController
  ) {
    addIcons({
      listOutline,
      warningOutline,
      constructOutline,
      checkmarkCircleOutline,
      cloudOfflineOutline,
      syncOutline,
      trashOutline,
      wifiOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.reportApi.initialize();
  }

  applyQuickFilter(status: ReportStatus | 'Todos'): void {
    this.reportApi.setStatusFilter(status);
    void this.router.navigate(['/tabs/reportes']);
  }

  toggleOfflineSimulation(offline: boolean): void {
    this.peripherals.setSimulatedOffline(offline);
    void this.presentToast(
      offline
        ? 'Modo offline simulado activado. Los reportes nuevos iran a cola local.'
        : 'Conectividad restablecida. Sincronizando cola pendiente...',
      offline ? 'warning' : 'success'
    );
  }

  async manualSync(): Promise<void> {
    if (!this.peripherals.isOnline) {
      await this.presentToast('No hay conexion disponible para sincronizar.', 'warning');
      return;
    }
    const { syncedCount } = await this.reportApi.syncPendingQueue();
    await this.reportApi.refreshFromApi();
    await this.presentToast(
      syncedCount > 0
        ? `Sincronizacion completada: ${syncedCount} cambio(s) enviados a la API.`
        : 'Datos actualizados desde el servidor remoto.',
      'success'
    );
  }

  async clearCache(): Promise<void> {
    await this.reportApi.clearLocalCacheAndReload();
    await this.presentToast('Cache local reiniciado y recargado.', 'primary');
  }

  private async presentToast(message: string, color: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2400,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}

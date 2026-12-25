import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonRow,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { cloudOfflineOutline, speedometerOutline, syncOutline, wifiOutline } from 'ionicons/icons';
import { Subject, takeUntil } from 'rxjs';
import { NetworkBannerComponent } from '../../components/network-banner/network-banner.component';
import { NetworkMetricsService } from '../../services/network-metrics.service';
import { PeripheralsService } from '../../services/peripherals.service';
import { ReportApiService } from '../../services/report-api.service';

@Component({
  selector: 'app-summary',
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonItem,
    IonIcon,
    IonLabel,
    IonButton,
    IonList,
    IonBadge,
    NetworkBannerComponent
  ],
  templateUrl: './summary.page.html',
  styles: [
    `
      .kpi-card {
        margin: 6px;
        text-align: center;
      }
      .kpi-label {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--geo-muted);
      }
      .kpi-value {
        font-size: 1.9rem;
        font-weight: 800;
        margin-top: 4px;
      }
      .kpi-value.primary { color: var(--ion-color-primary); }
      .kpi-value.warning { color: var(--ion-color-warning); }
      .kpi-value.secondary { color: var(--ion-color-secondary); }
      .kpi-value.success { color: var(--ion-color-success); }
      .section-card {
        margin: 12px 6px;
      }
      .log-url {
        font-size: 0.78rem;
        word-break: break-all;
      }
    `
  ]
})
export class SummaryPage implements OnInit, OnDestroy {
  readonly online$ = this.peripherals.online$;
  readonly pendingQueueCount$ = this.reportApi.pendingCount$;
  readonly httpLogs$ = this.metrics.logs$;

  totalCount = 0;
  pendingStatusCount = 0;
  reviewCount = 0;
  resolvedCount = 0;
  averageLatencyMs = 0;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly reportApi: ReportApiService,
    private readonly peripherals: PeripheralsService,
    private readonly metrics: NetworkMetricsService,
    private readonly toastCtrl: ToastController
  ) {
    addIcons({ wifiOutline, cloudOfflineOutline, syncOutline, speedometerOutline });
  }

  ngOnInit(): void {
    this.reportApi.reports$.pipe(takeUntil(this.destroy$)).subscribe((reports) => {
      this.totalCount = reports.length;
      this.pendingStatusCount = reports.filter((r) => r.status === 'Pendiente').length;
      this.reviewCount = reports.filter((r) => r.status === 'En revision').length;
      this.resolvedCount = reports.filter((r) => r.status === 'Resuelto').length;
    });

    this.metrics.logs$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.averageLatencyMs = this.metrics.getAverageLatencyMs();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  async syncNow(): Promise<void> {
    const { syncedCount } = await this.reportApi.syncPendingQueue();
    await this.reportApi.refreshFromApi();
    const toast = await this.toastCtrl.create({
      message:
        syncedCount > 0
          ? `${syncedCount} registro(s) sincronizados correctamente.`
          : 'Datos sincronizados con el servidor.',
      duration: 2200,
      color: 'success'
    });
    await toast.present();
  }
}

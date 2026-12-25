import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonRow,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  createOutline,
  locationOutline,
  partlySunnyOutline,
  timeOutline,
  trashOutline
} from 'ionicons/icons';
import { NetworkBannerComponent } from '../../components/network-banner/network-banner.component';
import { GeoReport, ReportStatus } from '../../models/report.model';
import { PeripheralsService } from '../../services/peripherals.service';
import { ReportApiService } from '../../services/report-api.service';

@Component({
  selector: 'app-report-detail',
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonButton,
    IonIcon,
    IonContent,
    IonBadge,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
    IonGrid,
    IonRow,
    IonCol,
    NetworkBannerComponent
  ],
  templateUrl: './report-detail.page.html',
  styles: [
    `
      .hero-photo {
        width: 100%;
        height: 230px;
        background: #0f172a;
      }
      .hero-photo img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .detail-wrapper {
        padding: 16px;
      }
      .badges-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 10px;
      }
      .detail-title {
        font-size: 1.35rem;
        font-weight: 800;
        margin: 0 0 8px;
        color: var(--ion-text-color);
      }
      .detail-desc {
        font-size: 0.96rem;
        line-height: 1.5;
        color: #334155;
        margin: 0 0 14px;
      }
      .info-card {
        margin: 0 0 12px;
      }
      .coords-text {
        font-size: 0.8rem;
        color: var(--geo-muted);
      }
      .action-buttons {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 18px;
        padding-bottom: 24px;
      }
    `
  ]
})
export class ReportDetailPage implements OnInit {
  report?: GeoReport;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly reportApi: ReportApiService,
    private readonly peripherals: PeripheralsService,
    private readonly alertCtrl: AlertController,
    private readonly toastCtrl: ToastController
  ) {
    addIcons({
      createOutline,
      trashOutline,
      locationOutline,
      partlySunnyOutline,
      timeOutline,
      alertCircleOutline
    });
  }

  ngOnInit(): void {
    this.loadCurrentReport();
  }

  ionViewWillEnter(): void {
    this.loadCurrentReport();
  }

  private loadCurrentReport(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.report = this.reportApi.getReportById(id);
    }
  }

  statusColor(status: ReportStatus): string {
    switch (status) {
      case 'Resuelto':
        return 'success';
      case 'En revision':
        return 'secondary';
      default:
        return 'warning';
    }
  }

  async changeStatus(newStatus: ReportStatus): Promise<void> {
    if (!this.report || this.report.status === newStatus) return;
    const { report, savedOffline } = await this.reportApi.updateReport(this.report.id, {
      status: newStatus
    });
    this.report = report;
    await this.peripherals.triggerSuccessHaptic();
    await this.showToast(
      savedOffline
        ? `Estado cambiado a "${newStatus}" en cola offline.`
        : `Estado actualizado a "${newStatus}" en la API.`,
      savedOffline ? 'warning' : 'success'
    );
  }

  editReport(): void {
    if (!this.report) return;
    void this.router.navigate(['/editar', this.report.id]);
  }

  async confirmDelete(): Promise<void> {
    if (!this.report) return;
    const alert = await this.alertCtrl.create({
      header: 'Confirmar eliminacion',
      message: `¿Seguro que deseas eliminar el reporte "${this.report.title}"? Esta accion no se puede deshacer.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            void this.executeDelete();
          }
        }
      ]
    });
    await alert.present();
  }

  private async executeDelete(): Promise<void> {
    if (!this.report) return;
    const { deletedOffline } = await this.reportApi.deleteReport(this.report.id);
    await this.showToast(
      deletedOffline
        ? 'Reporte eliminado localmente (pendiente sincronizar).'
        : 'Reporte eliminado correctamente de la API.',
      deletedOffline ? 'warning' : 'success'
    );
    await this.router.navigate(['/tabs/reportes']);
  }

  goBack(): void {
    void this.router.navigate(['/tabs/reportes']);
  }

  private async showToast(message: string, color: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2300,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}

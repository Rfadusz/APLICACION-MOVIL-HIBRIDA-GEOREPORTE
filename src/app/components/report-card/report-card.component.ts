import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  IonBadge,
  IonCard,
  IonCardContent,
  IonChip,
  IonIcon,
  IonItem,
  IonLabel,
  IonThumbnail
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chevronForwardOutline,
  cloudOfflineOutline,
  locationOutline,
  partlySunnyOutline,
  timeOutline
} from 'ionicons/icons';
import { GeoReport, ReportStatus } from '../../models/report.model';

/**
 * Componente presentacional reutilizable (Arquitectura basada en Componentes):
 * Aplica jerarquia visual, contraste de estados, ritmo y proporcion en el listado de incidencias.
 */
@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [
    CommonModule,
    IonCard,
    IonCardContent,
    IonItem,
    IonThumbnail,
    IonLabel,
    IonBadge,
    IonChip,
    IonIcon
  ],
  template: `
    <ion-card button (click)="selected.emit(report)" class="report-card">
      <ion-card-content class="card-body">
        <ion-item lines="none" class="card-item">
          <ion-thumbnail slot="start" class="thumb-box">
            <img [src]="report.photoDataUrl" [alt]="report.title" loading="lazy" />
          </ion-thumbnail>

          <ion-label class="ion-text-wrap">
            <div class="top-row">
              <ion-badge [color]="statusColor(report.status)">
                {{ report.status }}
              </ion-badge>
              <ion-badge color="danger" *ngIf="report.priority === 'Alta'">
                Prioridad Alta
              </ion-badge>
              <ion-badge color="warning" *ngIf="report.syncStatus === 'pending'">
                <ion-icon name="cloud-offline-outline"></ion-icon>
                Sin sincronizar
              </ion-badge>
            </div>

            <h2 class="report-title">{{ report.title }}</h2>

            <div class="meta-line">
              <ion-icon name="location-outline"></ion-icon>
              <span>{{ report.location.addressLabel }}</span>
            </div>

            <div class="bottom-row">
              <ion-chip outline color="primary" class="cat-chip">
                {{ report.category }}
              </ion-chip>
              <span class="meta-small" *ngIf="report.weather">
                <ion-icon name="partly-sunny-outline"></ion-icon>
                {{ report.weather.temperatureC }}°C
              </span>
              <span class="meta-small">
                <ion-icon name="time-outline"></ion-icon>
                {{ report.createdAt | date: 'dd/MM HH:mm' }}
              </span>
            </div>
          </ion-label>

          <ion-icon slot="end" name="chevron-forward-outline" color="medium"></ion-icon>
        </ion-item>
      </ion-card-content>
    </ion-card>
  `,
  styles: [
    `
      .report-card {
        margin: 10px 14px;
      }
      .card-body {
        padding: 8px 6px;
      }
      .card-item {
        --padding-start: 6px;
        --inner-padding-end: 6px;
        --background: transparent;
      }
      .thumb-box {
        --size: 76px;
        --border-radius: 10px;
        overflow: hidden;
        border: 1px solid var(--geo-border);
      }
      .top-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 6px;
      }
      .report-title {
        font-size: 1rem;
        font-weight: 700;
        color: var(--ion-text-color);
        margin: 0 0 4px;
      }
      .meta-line {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 0.84rem;
        color: var(--geo-muted);
        margin-bottom: 6px;
      }
      .bottom-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .cat-chip {
        margin: 0;
        min-height: 26px;
        height: 26px;
        font-size: 0.74rem;
      }
      .meta-small {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 0.76rem;
        color: var(--geo-muted);
      }
    `
  ]
})
export class ReportCardComponent {
  @Input({ required: true }) report!: GeoReport;
  @Output() selected = new EventEmitter<GeoReport>();

  constructor() {
    addIcons({
      locationOutline,
      timeOutline,
      partlySunnyOutline,
      cloudOfflineOutline,
      chevronForwardOutline
    });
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
}

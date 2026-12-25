import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import {
  IonBadge,
  IonIcon,
  IonLabel,
  IonTabBar,
  IonTabButton,
  IonTabs
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addCircleOutline, listOutline, statsChartOutline } from 'ionicons/icons';
import { ReportApiService } from '../../services/report-api.service';

@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [CommonModule, IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel, IonBadge],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="reportes" href="/tabs/reportes">
          <ion-icon name="list-outline"></ion-icon>
          <ion-label>Reportes</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="nuevo" href="/tabs/nuevo">
          <ion-icon name="add-circle-outline"></ion-icon>
          <ion-label>Nuevo</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="resumen" href="/tabs/resumen">
          <ion-icon name="stats-chart-outline"></ion-icon>
          <ion-label>Resumen</ion-label>
          <ion-badge color="warning" *ngIf="((pendingCount$ | async) || 0) > 0">
            {{ pendingCount$ | async }}
          </ion-badge>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `
})
export class TabsPage {
  readonly pendingCount$ = this.reportApi.pendingCount$;

  constructor(private readonly reportApi: ReportApiService) {
    addIcons({ listOutline, addCircleOutline, statsChartOutline });
  }
}

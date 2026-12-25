import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  alertCircleOutline,
  filterOutline,
  refreshOutline
} from 'ionicons/icons';
import {
  BehaviorSubject,
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  takeUntil
} from 'rxjs';
import { NetworkBannerComponent } from '../../components/network-banner/network-banner.component';
import { ReportCardComponent } from '../../components/report-card/report-card.component';
import { GeoReport, ReportCategory, ReportStatus } from '../../models/report.model';
import { ReportApiService } from '../../services/report-api.service';

@Component({
  selector: 'app-reports-list',
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonButton,
    IonIcon,
    IonSearchbar,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonChip,
    IonCard,
    IonItem,
    IonSkeletonText,
    IonList,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonFab,
    IonFabButton,
    NetworkBannerComponent,
    ReportCardComponent
  ],
  templateUrl: './reports-list.page.html',
  styles: [
    `
      .filter-bar {
        padding: 10px 14px 4px;
      }
      .category-chips {
        display: flex;
        overflow-x: auto;
        gap: 6px;
        padding: 6px 14px 4px;
      }
      .reports-list {
        background: transparent;
        padding-bottom: 76px;
      }
      .empty-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
      }
    `
  ]
})
export class ReportsListPage implements OnInit, OnDestroy {
  readonly loading$ = this.reportApi.loading$;
  readonly categories: Array<'Todas' | ReportCategory> = [
    'Todas',
    'Bache en calzada',
    'Luminaria apagada',
    'Microbasural',
    'Senaletica danada',
    'Fuga de agua'
  ];

  selectedStatus: ReportStatus | 'Todos' = 'Todos';
  selectedCategory: 'Todas' | ReportCategory = 'Todas';
  searchTerm = '';

  allFiltered: GeoReport[] = [];
  visibleReports: GeoReport[] = [];
  filteredTotal = 0;
  private pageSize = 5;

  private readonly searchSubject = new BehaviorSubject<string>('');
  private readonly categorySubject = new BehaviorSubject<'Todas' | ReportCategory>('Todas');
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly reportApi: ReportApiService,
    private readonly router: Router,
    private readonly toastCtrl: ToastController
  ) {
    addIcons({ refreshOutline, addOutline, alertCircleOutline, filterOutline });
  }

  ngOnInit(): void {
    // Optimizacion RxJS: debounceTime(350) + distinctUntilChanged() en el buscador
    const debouncedSearch$ = this.searchSubject.pipe(
      debounceTime(350),
      map((text) => text.trim().toLowerCase()),
      distinctUntilChanged()
    );

    combineLatest([
      this.reportApi.reports$,
      this.reportApi.activeStatusFilter$,
      this.categorySubject,
      debouncedSearch$
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([reports, statusFilter, categoryFilter, query]) => {
        this.selectedStatus = statusFilter;
        this.allFiltered = reports.filter((r) => {
          const matchesStatus = statusFilter === 'Todos' || r.status === statusFilter;
          const matchesCat = categoryFilter === 'Todas' || r.category === categoryFilter;
          const matchesQuery =
            !query ||
            r.title.toLowerCase().includes(query) ||
            r.description.toLowerCase().includes(query) ||
            r.category.toLowerCase().includes(query) ||
            r.location.addressLabel.toLowerCase().includes(query);
          return matchesStatus && matchesCat && matchesQuery;
        });

        this.filteredTotal = this.allFiltered.length;
        this.pageSize = 5;
        this.visibleReports = this.allFiltered.slice(0, this.pageSize);
      });
  }

  /** Ciclo de vida Ionic: asegura que los datos esten inicializados al entrar a la vista */
  ionViewWillEnter(): void {
    void this.reportApi.initialize(false);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchInput(event: CustomEvent): void {
    const val = (event.detail?.value ?? '') as string;
    this.searchTerm = val;
    this.searchSubject.next(val);
  }

  onStatusChange(event: CustomEvent): void {
    const val = (event.detail?.value ?? 'Todos') as ReportStatus | 'Todos';
    this.reportApi.setStatusFilter(val);
  }

  selectCategory(cat: 'Todas' | ReportCategory): void {
    this.selectedCategory = cat;
    this.categorySubject.next(cat);
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.searchSubject.next('');
    this.selectedCategory = 'Todas';
    this.categorySubject.next('Todas');
    this.reportApi.setStatusFilter('Todos');
  }

  loadMore(event: CustomEvent): void {
    setTimeout(() => {
      this.pageSize += 5;
      this.visibleReports = this.allFiltered.slice(0, this.pageSize);
      (event.target as HTMLIonInfiniteScrollElement).complete();
    }, 250);
  }

  async handlePullRefresh(event: CustomEvent): Promise<void> {
    try {
      await this.reportApi.syncPendingQueue();
      await this.reportApi.refreshFromApi();
    } catch {
      await this.showToast('Sin conexion. Mostrando reportes cacheados localmente.', 'warning');
    } finally {
      (event.target as HTMLIonRefresherElement).complete();
    }
  }

  async manualRefresh(): Promise<void> {
    try {
      await this.reportApi.refreshFromApi();
      await this.showToast('Listado actualizado desde la API.', 'success');
    } catch {
      await this.showToast('No fue posible conectar con la API. Usando cache local.', 'warning');
    }
  }

  openDetail(report: GeoReport): void {
    void this.router.navigate(['/reporte', report.id]);
  }

  goToNewReport(): void {
    void this.router.navigate(['/tabs/nuevo']);
  }

  trackByReportId(_index: number, item: GeoReport): string {
    return item.id;
  }

  private async showToast(message: string, color: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2200,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}

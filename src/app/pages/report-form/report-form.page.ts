import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonMenuButton,
  IonNote,
  IonRow,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  cameraOutline,
  checkmarkCircleOutline,
  imagesOutline,
  locateOutline,
  locationOutline,
  partlySunnyOutline
} from 'ionicons/icons';
import { Subject, switchMap, takeUntil } from 'rxjs';
import { NetworkBannerComponent } from '../../components/network-banner/network-banner.component';
import {
  GeoLocationData,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  WeatherSnapshot
} from '../../models/report.model';
import { LocationEnrichmentService } from '../../services/location-enrichment.service';
import { PeripheralsService } from '../../services/peripherals.service';
import { ReportApiService } from '../../services/report-api.service';

@Component({
  selector: 'app-report-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonGrid,
    IonRow,
    IonCol,
    IonButton,
    IonIcon,
    IonSpinner,
    IonChip,
    IonLabel,
    IonItem,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonNote,
    NetworkBannerComponent
  ],
  templateUrl: './report-form.page.html',
  styles: [
    `
      .form-card {
        margin: 0 0 16px;
      }
      .photo-preview-box {
        width: 100%;
        height: 190px;
        border-radius: 10px;
        overflow: hidden;
        background: #0f172a;
        border: 1px solid var(--geo-border);
      }
      .photo-preview-box img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .gps-info-box {
        margin-top: 12px;
        padding: 10px 12px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid var(--geo-border);
      }
      .gps-info-box p {
        margin: 0 0 4px;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .gps-coords {
        font-size: 0.82rem;
        color: var(--geo-muted);
      }
      .field-item {
        margin-bottom: 10px;
        --border-radius: 10px;
      }
      .error-note {
        display: block;
        margin: -6px 0 10px 4px;
        font-size: 0.78rem;
      }
      .submit-box {
        margin-top: 8px;
        padding-bottom: 24px;
      }
    `
  ]
})
export class ReportFormPage implements OnInit, OnDestroy {
  readonly categories: ReportCategory[] = [
    'Bache en calzada',
    'Luminaria apagada',
    'Microbasural',
    'Senaletica danada',
    'Fuga de agua'
  ];

  reportForm: FormGroup;
  isEditMode = false;
  editingId: string | null = null;
  isSubmitting = false;
  locating = false;

  photoDataUrl = 'assets/placeholder-report.svg';
  currentLocation: GeoLocationData | null = null;
  currentWeather?: WeatherSnapshot;

  // switchMap cancela automaticamente enriquecimientos anteriores si el usuario presiona GPS varias veces
  private readonly coordsTrigger$ = new Subject<{ lat: number; lon: number; accuracy: number }>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly peripherals: PeripheralsService,
    private readonly enrichment: LocationEnrichmentService,
    private readonly reportApi: ReportApiService,
    private readonly toastCtrl: ToastController
  ) {
    addIcons({
      cameraOutline,
      imagesOutline,
      locateOutline,
      locationOutline,
      partlySunnyOutline,
      checkmarkCircleOutline
    });

    this.reportForm = this.fb.group({
      title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(80)]],
      category: ['Bache en calzada' as ReportCategory, Validators.required],
      priority: ['Media' as ReportPriority, Validators.required],
      status: ['Pendiente' as ReportStatus],
      description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]]
    });
  }

  ngOnInit(): void {
    this.coordsTrigger$
      .pipe(
        switchMap(({ lat, lon, accuracy }) =>
          this.enrichment.enrichCoordinates(lat, lon).pipe(
            takeUntil(this.destroy$)
          )
        ),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (enriched) => {
          if (this.currentLocation) {
            this.currentLocation = {
              ...this.currentLocation,
              addressLabel: enriched.addressLabel,
              commune: enriched.commune
            };
          }
          this.currentWeather = enriched.weather;
          this.locating = false;
        },
        error: () => {
          this.locating = false;
        }
      });

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const existing = this.reportApi.getReportById(idParam);
      if (existing) {
        this.isEditMode = true;
        this.editingId = existing.id;
        this.photoDataUrl = existing.photoDataUrl;
        this.currentLocation = existing.location;
        this.currentWeather = existing.weather;
        this.reportForm.patchValue({
          title: existing.title,
          category: existing.category,
          priority: existing.priority,
          status: existing.status,
          description: existing.description
        });
      }
    } else {
      void this.captureLocation();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  isInvalid(controlName: string): boolean {
    const ctrl = this.reportForm.get(controlName);
    return Boolean(ctrl && ctrl.invalid && (ctrl.dirty || ctrl.touched));
  }

  async takePhoto(fromGallery: boolean): Promise<void> {
    try {
      await this.peripherals.triggerLightTap();
      this.photoDataUrl = await this.peripherals.captureEvidencePhoto(fromGallery);
      await this.showToast('Fotografia capturada y optimizada correctamente.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo capturar la imagen.';
      await this.showToast(msg, 'warning');
    }
  }

  async captureLocation(): Promise<void> {
    this.locating = true;
    try {
      const coords = await this.peripherals.getCurrentCoordinates();
      this.currentLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        addressLabel: `Coordenadas ${coords.latitude}, ${coords.longitude}`
      };

      if (this.peripherals.isOnline) {
        this.coordsTrigger$.next({
          lat: coords.latitude,
          lon: coords.longitude,
          accuracy: coords.accuracy
        });
      } else {
        this.locating = false;
        await this.showToast(
          'GPS capturado sin internet. Se usaran coordenadas locales.',
          'warning'
        );
      }
    } catch (err) {
      this.locating = false;
      const msg = err instanceof Error ? err.message : 'Error al obtener GPS.';
      await this.showToast(msg, 'danger');
    }
  }

  async submitReport(): Promise<void> {
    if (this.reportForm.invalid || this.isSubmitting) {
      this.reportForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    const formVal = this.reportForm.value;
    const location: GeoLocationData = this.currentLocation ?? {
      latitude: -33.5228,
      longitude: -70.5982,
      accuracy: 50,
      addressLabel: 'Ubicacion manual sin GPS',
      commune: 'Santiago'
    };

    try {
      if (this.isEditMode && this.editingId) {
        const { savedOffline } = await this.reportApi.updateReport(this.editingId, {
          title: formVal.title,
          category: formVal.category,
          priority: formVal.priority,
          status: formVal.status,
          description: formVal.description,
          photoDataUrl: this.photoDataUrl,
          location,
          weather: this.currentWeather
        });
        await this.peripherals.triggerSuccessHaptic();
        await this.showToast(
          savedOffline
            ? 'Cambios guardados en cola offline.'
            : 'Incidencia actualizada correctamente en la API.',
          savedOffline ? 'warning' : 'success'
        );
        await this.router.navigate(['/reporte', this.editingId]);
      } else {
        const { savedOffline } = await this.reportApi.createReport({
          title: formVal.title,
          category: formVal.category,
          priority: formVal.priority,
          description: formVal.description,
          photoDataUrl: this.photoDataUrl,
          location,
          weather: this.currentWeather
        });
        await this.peripherals.triggerSuccessHaptic();
        await this.showToast(
          savedOffline
            ? 'Sin conexion: reporte guardado en cola local para sincronizar.'
            : 'Reporte enviado y sincronizado con exito.',
          savedOffline ? 'warning' : 'success'
        );
        // Limpieza automatica del formulario tras guardar
        this.reportForm.reset({
          title: '',
          category: 'Bache en calzada',
          priority: 'Media',
          status: 'Pendiente',
          description: ''
        });
        this.photoDataUrl = 'assets/placeholder-report.svg';
        await this.router.navigate(['/tabs/reportes']);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el reporte.';
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting = false;
    }
  }

  private async showToast(message: string, color: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2400,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}

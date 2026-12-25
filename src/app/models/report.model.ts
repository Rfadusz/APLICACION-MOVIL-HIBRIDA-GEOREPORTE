export type ReportCategory =
  | 'Bache en calzada'
  | 'Luminaria apagada'
  | 'Microbasural'
  | 'Senaletica danada'
  | 'Fuga de agua';

export type ReportStatus = 'Pendiente' | 'En revision' | 'Resuelto';

export type ReportPriority = 'Alta' | 'Media' | 'Baja';

export type SyncStatus = 'synced' | 'pending';

export interface GeoLocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  addressLabel: string;
  commune?: string;
}

export interface WeatherSnapshot {
  temperatureC: number;
  windSpeedKmh: number;
  weatherCode: number;
  description: string;
}

export interface GeoReport {
  id: string;
  remoteId?: number;
  title: string;
  description: string;
  category: ReportCategory;
  priority: ReportPriority;
  status: ReportStatus;
  photoDataUrl: string;
  location: GeoLocationData;
  weather?: WeatherSnapshot;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface CreateReportDTO {
  title: string;
  description: string;
  category: ReportCategory;
  priority: ReportPriority;
  photoDataUrl: string;
  location: GeoLocationData;
  weather?: WeatherSnapshot;
}

export interface PendingSyncOperation {
  opId: string;
  type: 'CREATE' | 'UPDATE' | 'DELETE';
  reportId: string;
  payload?: GeoReport;
  createdAt: string;
}

/** DTO de respuesta de JSONPlaceholder / API REST */
export interface RemotePostDTO {
  id?: number;
  userId?: number;
  title: string;
  body: string;
}

/** DTO de respuesta de OpenStreetMap Nominatim */
export interface NominatimReverseDTO {
  display_name?: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    city?: string;
    town?: string;
    municipality?: string;
  };
}

/** DTO de respuesta de Open-Meteo */
export interface OpenMeteoCurrentDTO {
  current?: {
    temperature_2m: number;
    weather_code: number;
    wind_speed_10m: number;
  };
}

export interface HttpMetricLog {
  id: string;
  method: string;
  url: string;
  status: number;
  durationMs: number;
  timestamp: string;
  ok: boolean;
}

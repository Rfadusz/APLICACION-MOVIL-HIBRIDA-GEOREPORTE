export const environment = {
  production: false,
  /**
   * API REST CRUD externa para reportes:
   * Por defecto utiliza JSONPlaceholder (verificable, sin API key) complementado con
   * persistencia local sincronizada en @capacitor/preferences.
   * Si desea usar MockAPI.io, cambie apiMode a 'mockapi' y pegue la URL de su recurso.
   */
  apiMode: 'jsonplaceholder' as 'jsonplaceholder' | 'mockapi',
  reportsApiUrl: 'https://jsonplaceholder.typicode.com/posts',
  nominatimReverseUrl: 'https://nominatim.openstreetmap.org/reverse',
  openMeteoUrl: 'https://api.open-meteo.com/v1/forecast',
  httpTimeoutMs: 8000,
  httpRetryCount: 2
};

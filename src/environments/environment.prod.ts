export const environment = {
  production: true,
  apiMode: 'jsonplaceholder' as 'jsonplaceholder' | 'mockapi',
  reportsApiUrl: 'https://jsonplaceholder.typicode.com/posts',
  nominatimReverseUrl: 'https://nominatim.openstreetmap.org/reverse',
  openMeteoUrl: 'https://api.open-meteo.com/v1/forecast',
  httpTimeoutMs: 8000,
  httpRetryCount: 2
};

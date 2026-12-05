import { apiConfig } from './config';

export function buildApiHubUrl(hubPath: string) {
  const base = (apiConfig.baseURL || '')
    .replace(/\/api\/?$/i, '')
    .replace(/\/+$/, '');
  return base ? `${base}${hubPath}` : '';
}

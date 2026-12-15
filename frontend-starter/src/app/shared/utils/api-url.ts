declare global {
  interface Window {
    gpcConfig?: {
      apiBaseUrl?: string;
    };
  }
}

export function resolveApiUrl(url: string, apiBaseUrl: string): string {
  if (!url.startsWith('/api/')) {
    return url;
  }

  const baseUrl = apiBaseUrl.replace(/\/+$/, '');
  return baseUrl ? `${baseUrl}${url}` : url;
}


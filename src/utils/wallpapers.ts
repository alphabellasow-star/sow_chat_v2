export type WallpaperId =
  | 'default'
  | 'ocean'
  | 'emerald'
  | 'sunset'
  | 'royal'
  | 'graphite'
  | 'geometric'
  | 'sakura'
  | 'custom';

export interface WallpaperOption {
  id: Exclude<WallpaperId, 'custom'>;
  name: string;
  previewLight: string;
  previewDark: string;
}

export const WALLPAPERS: WallpaperOption[] = [
  {
    id: 'default',
    name: 'Classique',
    previewLight:
      'radial-gradient(at 0% 0%, rgba(59,130,246,0.35), transparent 60%), radial-gradient(at 100% 100%, rgba(139,92,246,0.35), transparent 60%), linear-gradient(135deg, #eef2ff 0%, #f5f0ff 100%)',
    previewDark:
      'radial-gradient(at 0% 0%, rgba(37,99,235,0.45), transparent 60%), radial-gradient(at 100% 100%, rgba(124,58,237,0.45), transparent 60%), linear-gradient(145deg, #070b18 0%, #150e2e 100%)',
  },
  {
    id: 'ocean',
    name: 'Océan',
    previewLight:
      'radial-gradient(at 15% 15%, rgba(14,165,233,0.42), transparent 58%), radial-gradient(at 90% 90%, rgba(20,184,166,0.36), transparent 60%), linear-gradient(135deg, #e0f2fe 0%, #ccfbf1 100%)',
    previewDark:
      'radial-gradient(at 15% 15%, rgba(14,165,233,0.42), transparent 58%), radial-gradient(at 90% 90%, rgba(13,148,136,0.4), transparent 60%), linear-gradient(145deg, #04131e 0%, #07222c 100%)',
  },
  {
    id: 'emerald',
    name: 'Émeraude',
    previewLight:
      'radial-gradient(at 10% 10%, rgba(16,185,129,0.35), transparent 58%), radial-gradient(at 90% 85%, rgba(52,211,153,0.3), transparent 60%), linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
    previewDark:
      'radial-gradient(at 10% 10%, rgba(5,150,105,0.42), transparent 58%), radial-gradient(at 90% 85%, rgba(20,184,166,0.34), transparent 60%), linear-gradient(145deg, #041612 0%, #08231d 100%)',
  },
  {
    id: 'sunset',
    name: 'Coucher de soleil',
    previewLight:
      'radial-gradient(at 12% 10%, rgba(251,146,60,0.42), transparent 58%), radial-gradient(at 90% 90%, rgba(244,63,94,0.32), transparent 60%), linear-gradient(135deg, #fff7ed 0%, #ffe4e6 100%)',
    previewDark:
      'radial-gradient(at 12% 10%, rgba(234,88,12,0.4), transparent 58%), radial-gradient(at 90% 90%, rgba(190,18,60,0.42), transparent 60%), linear-gradient(145deg, #1b0c09 0%, #240c1a 100%)',
  },
  {
    id: 'royal',
    name: 'Royal',
    previewLight:
      'radial-gradient(at 10% 10%, rgba(99,102,241,0.42), transparent 58%), radial-gradient(at 90% 85%, rgba(217,70,239,0.32), transparent 60%), linear-gradient(135deg, #eef2ff 0%, #fae8ff 100%)',
    previewDark:
      'radial-gradient(at 10% 10%, rgba(79,70,229,0.52), transparent 58%), radial-gradient(at 90% 85%, rgba(192,38,211,0.4), transparent 60%), linear-gradient(145deg, #0a0820 0%, #1c0b2e 100%)',
  },
  {
    id: 'sakura',
    name: 'Rose Boréal',
    previewLight:
      'radial-gradient(at 15% 15%, rgba(244,114,182,0.38), transparent 58%), radial-gradient(at 88% 88%, rgba(129,140,248,0.3), transparent 60%), linear-gradient(135deg, #fdf2f8 0%, #eef2ff 100%)',
    previewDark:
      'radial-gradient(at 15% 15%, rgba(219,39,119,0.38), transparent 58%), radial-gradient(at 88% 88%, rgba(99,102,241,0.38), transparent 60%), linear-gradient(145deg, #1a0b16 0%, #121029 100%)',
  },
  {
    id: 'geometric',
    name: 'Motif discret',
    previewLight:
      'radial-gradient(rgba(79,70,229,0.22) 1.2px, transparent 1.2px) 0 0 / 12px 12px, linear-gradient(135deg, #f1f5f9 0%, #eef2ff 100%)',
    previewDark:
      'radial-gradient(rgba(165,180,252,0.2) 1.2px, transparent 1.2px) 0 0 / 12px 12px, linear-gradient(145deg, #0a0f1d 0%, #111834 100%)',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    previewLight:
      'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
    previewDark:
      'linear-gradient(145deg, #090b10 0%, #141923 100%)',
  },
];

const VALID_IDS = new Set<string>(['default', 'ocean', 'emerald', 'sunset', 'royal', 'graphite', 'geometric', 'sakura', 'custom']);

function storageKey(uid?: string): string {
  return uid ? `sowchat_wallpaper_${uid}` : 'sowchat_wallpaper_global';
}

function customImageKey(uid?: string): string {
  return uid ? `sowchat_wallpaper_img_${uid}` : 'sowchat_wallpaper_img_global';
}

export function loadWallpaperPreference(uid?: string): { id: WallpaperId; customUrl: string } {
  try {
    const rawId = localStorage.getItem(storageKey(uid)) || localStorage.getItem(storageKey()) || 'default';
    const customUrl = localStorage.getItem(customImageKey(uid)) || localStorage.getItem(customImageKey()) || '';
    const id: WallpaperId = VALID_IDS.has(rawId) ? (rawId as WallpaperId) : 'default';
    if (id === 'custom' && !customUrl) {
      return { id: 'default', customUrl: '' };
    }
    return { id, customUrl };
  } catch {
    return { id: 'default', customUrl: '' };
  }
}

export function saveWallpaperPreference(uid: string | undefined, id: WallpaperId, customUrl?: string): void {
  try {
    localStorage.setItem(storageKey(uid), id);
    localStorage.setItem(storageKey(), id);
    if (typeof customUrl === 'string') {
      if (customUrl) {
        localStorage.setItem(customImageKey(uid), customUrl);
        localStorage.setItem(customImageKey(), customUrl);
      } else {
        localStorage.removeItem(customImageKey(uid));
        localStorage.removeItem(customImageKey());
      }
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function applyWallpaperToDocument(id: WallpaperId, customUrl?: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (id === 'custom' && customUrl) {
    root.dataset.wallpaper = 'custom';
    // Safely wrap URL for CSS custom property
    const safeUrl = customUrl.replace(/["\\]/g, '');
    root.style.setProperty('--sow-custom-wallpaper', `url("${safeUrl}")`);
  } else {
    root.dataset.wallpaper = VALID_IDS.has(id) && id !== 'custom' ? id : 'default';
    root.style.removeProperty('--sow-custom-wallpaper');
  }
}

import { Player } from '../types/football';

export const PLAYER_PHOTOS_VAULT_KEY = 'tghilgen04_player_photos_v4';
const IDB_NAME = 'tghilgen04_media_db';
const IDB_STORE = 'player_photos';
const IDB_VERSION = 1;

export function isAuthenticPlayerPhoto(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.includes('unsplash.com') || trimmed.includes('images.unsplash')) return false;
  if (trimmed.startsWith('data:image/svg+xml')) return false;
  return true;
}

export async function compressPhotoDataUrl(
  dataUrl: string,
  maxSide = 260,
  quality = 0.78
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
  if (!dataUrl.startsWith('data:image/')) return dataUrl;
  if (dataUrl.length <= 28000) return dataUrl;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(dataUrl), 2500);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.width || maxSide;
        let height = img.height || maxSide;
        if (width > height) {
          if (width > maxSide) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          }
        } else {
          if (height > maxSide) {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        finish(compressed || dataUrl);
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = ev.target?.result;
      if (typeof res === 'string') {
        resolve(res);
      } else {
        reject(new Error('Datei konnte nicht gelesen werden.'));
      }
    };
    reader.onerror = () => reject(new Error('Fehler beim Lesen der Bilddatei.'));
    reader.readAsDataURL(file);
  });
}

export async function readAndCompressImageFile(
  file: File,
  maxSide = 260,
  quality = 0.78
): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  return compressPhotoDataUrl(raw, maxSide, quality);
}

export async function compressSponsorLogoDataUrl(
  dataUrl: string,
  maxSide = 320,
  quality = 0.82
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
  if (!dataUrl.startsWith('data:image/')) return dataUrl;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(dataUrl), 2500);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.width || maxSide;
        let height = img.height || maxSide;
        if (width > height) {
          if (width > maxSide) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          }
        } else if (height > maxSide) {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        finish(compressed || dataUrl);
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

export async function compressGalleryImageDataUrl(
  dataUrl: string,
  maxSide = 820,
  quality = 0.76
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('data:image/svg+xml')) return '';
  if (!dataUrl.startsWith('data:image/')) return dataUrl;
  if (dataUrl.length <= 65000) return dataUrl;

  const resizePass = (side: number, q: number): Promise<string> =>
    new Promise((resolve) => {
      let settled = false;
      const finish = (val: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => finish(dataUrl), 2500);
      const img = new Image();
      img.onload = () => {
        try {
          let width = img.width || side;
          let height = img.height || side;
          if (width > height) {
            if (width > side) {
              height = Math.round((height * side) / width);
              width = side;
            }
          } else {
            if (height > side) {
              width = Math.round((width * side) / height);
              height = side;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(dataUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', q);
          finish(compressed || dataUrl);
        } catch {
          finish(dataUrl);
        }
      };
      img.onerror = () => finish(dataUrl);
      img.src = dataUrl;
    });

  let result = await resizePass(maxSide, quality);
  if (result.length > 110000) {
    result = await resizePass(640, 0.62);
  }
  return result;
}

export async function readAndCompressGalleryImageFile(file: File): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  return compressGalleryImageDataUrl(raw);
}

export function loadPlayerPhotosFromLocalVault(): Record<string, string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(PLAYER_PHOTOS_VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && isAuthenticPlayerPhoto(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePlayerPhotosToLocalVault(players: Player[]): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const vault: Record<string, string> = loadPlayerPhotosFromLocalVault();
    for (const p of players) {
      if (p?.id && isAuthenticPlayerPhoto(p.photoUrl)) {
        vault[p.id] = p.photoUrl as string;
      }
    }
    window.localStorage.setItem(PLAYER_PHOTOS_VAULT_KEY, JSON.stringify(vault));
    return true;
  } catch (e) {
    console.warn('localStorage photo vault warning:', e);
    return false;
  }
}

function openMediaDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        resolve(null);
        return;
      }
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePlayerPhotoToIdb(playerId: string, dataUrl: string): Promise<void> {
  if (!playerId || !isAuthenticPlayerPhoto(dataUrl)) return;
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, playerId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function saveAllPlayerPhotosToIdb(photosById: Record<string, string>): Promise<void> {
  const entries = Object.entries(photosById).filter(([, url]) => isAuthenticPlayerPhoto(url));
  if (entries.length === 0) return;
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      for (const [id, url] of entries) {
        store.put(url, id);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadAllPlayerPhotosFromIdb(): Promise<Record<string, string>> {
  const db = await openMediaDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const out: Record<string, string> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string' && isAuthenticPlayerPhoto(cursor.value)) {
            out[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          db.close();
          resolve(out);
        }
      };
      cursorReq.onerror = () => {
        db.close();
        resolve(out);
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}

export async function deletePlayerPhotoFromIdb(playerId: string): Promise<void> {
  if (!playerId) return;
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(playerId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

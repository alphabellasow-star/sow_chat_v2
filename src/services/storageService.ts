import { getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { app, auth } from '../lib/firebase';
import { blobToDataUrl } from '../utils/media';
import { MAX_INLINE_BYTES, sanitizeId } from '../utils/validation';

export interface UploadSowChatMediaParams {
  file: Blob;
  fileName: string;
  contentType?: string;
  folder: 'chat' | 'statuses';
  userId: string;
  onProgress?: (percent: number) => void;
}

async function uploadViaFirebaseStorage(params: UploadSowChatMediaParams): Promise<string> {
  const storage = getStorage(app);
  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-64) || 'media.bin';
  const objectPath = `${params.folder}/${sanitizeId(params.userId)}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, objectPath);

  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: params.contentType || 'application/octet-stream',
    });

    let settled = false;
    let lastBytes = 0;
    const stallTimer = window.setTimeout(() => {
      if (!settled && lastBytes === 0) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(new Error('storage_timeout'));
      }
    }, 5500);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.bytesTransferred > 0) {
          lastBytes = snap.bytesTransferred;
          window.clearTimeout(stallTimer);
        }
        if (snap.totalBytes > 0) {
          const pct = Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          params.onProgress?.(pct);
        }
      },
      (err) => {
        window.clearTimeout(stallTimer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
      async () => {
        window.clearTimeout(stallTimer);
        if (settled) return;
        settled = true;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          params.onProgress?.(100);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

async function uploadViaSowChatServer(params: UploadSowChatMediaParams): Promise<string> {
  const currentUser = auth.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken() : '';
  if (!idToken) {
    throw new Error('Authentification requise pour envoyer ce média.');
  }

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-SowChat-Filename', params.fileName.replace(/[^\x20-\x7E]/g, '_') || 'media.bin');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        params.onProgress?.(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { url?: string };
          if (parsed.url) {
            params.onProgress?.(100);
            resolve(parsed.url);
            return;
          }
        } catch {
          // fall through to error
        }
      }
      reject(new Error(`Échec de l’envoi (${xhr.status}).`));
    };

    xhr.onerror = () => reject(new Error('Connexion interrompue pendant l’envoi.'));
    xhr.onabort = () => reject(new Error('Envoi annulé.'));
    xhr.send(params.file);
  });
}

export async function uploadSowChatMedia(params: UploadSowChatMediaParams): Promise<string> {
  if (params.file.size <= MAX_INLINE_BYTES) {
    const dataUrl = await blobToDataUrl(params.file);
    params.onProgress?.(100);
    return dataUrl;
  }

  try {
    return await uploadViaFirebaseStorage(params);
  } catch {
    return await uploadViaSowChatServer(params);
  }
}

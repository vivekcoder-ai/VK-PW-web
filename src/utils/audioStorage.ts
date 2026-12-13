/**
 * IndexedDB storage for local NotebookLM podcast audio files (.mp3, .wav, .m4a, .ogg, .aac).
 * Keeps large binary audio blobs out of localStorage while persisting cleanly across reloads.
 */

const DB_NAME = 'vk_pw_notebooklm_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'chapter_audio';

export interface StoredChapterAudio {
  chapterId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  savedAt: string;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'chapterId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open audio database.'));
  });
}

export async function saveChapterAudio(
  chapterId: string,
  file: File
): Promise<{ fileName: string; sizeBytes: number; mimeType: string }> {
  const db = await openAudioDb();
  const record: StoredChapterAudio = {
    chapterId,
    fileName: file.name,
    mimeType: file.type || 'audio/mpeg',
    sizeBytes: file.size,
    blob: file,
    savedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);

    tx.oncomplete = () => {
      db.close();
      resolve({
        fileName: record.fileName,
        sizeBytes: record.sizeBytes,
        mimeType: record.mimeType,
      });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to store NotebookLM audio file.'));
    };
  });
}

export async function getChapterAudio(chapterId: string): Promise<StoredChapterAudio | null> {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(chapterId);

      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredChapterAudio | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read NotebookLM audio file.'));
      };
    });
  } catch {
    return null;
  }
}

export async function deleteChapterAudio(chapterId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(chapterId);

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to remove NotebookLM audio file.'));
      };
    });
  } catch {
    // Ignore cleanup error if IDB unavailable
  }
}

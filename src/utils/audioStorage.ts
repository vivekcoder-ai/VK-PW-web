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

export interface AudioLibraryItemMeta {
  chapterId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  savedAt: string;
}

export interface AudioLibraryStats {
  count: number;
  totalSizeBytes: number;
  items: AudioLibraryItemMeta[];
}

export interface AudioBackupProgress {
  current: number;
  total: number;
  fileName: string;
  percent: number;
}

export interface RestoredAudioMeta {
  chapterId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const yieldToUi = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Reads audio count, total size, and metadata using an IDB cursor without decoding binary blobs.
 */
export async function getAudioLibraryStats(): Promise<AudioLibraryStats> {
  try {
    const db = await openAudioDb();
    return await new Promise<AudioLibraryStats>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      const items: AudioLibraryItemMeta[] = [];
      let totalSizeBytes = 0;

      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as StoredChapterAudio;
          const bytes = Number(val.sizeBytes) || val.blob?.size || 0;
          totalSizeBytes += bytes;
          items.push({
            chapterId: val.chapterId,
            fileName: val.fileName || 'NotebookLM Audio',
            mimeType: val.mimeType || val.blob?.type || 'audio/mpeg',
            sizeBytes: bytes,
            savedAt: val.savedAt || '',
          });
          cursor.continue();
        } else {
          db.close();
          resolve({
            count: items.length,
            totalSizeBytes,
            items,
          });
        }
      };

      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to inspect local audio library.'));
      };
    });
  } catch {
    return { count: 0, totalSizeBytes: 0, items: [] };
  }
}

/**
 * Lists only keys in IndexedDB so we can stream one audio record at a time on low-RAM devices.
 */
async function listAudioChapterKeys(): Promise<string[]> {
  const db = await openAudioDb();
  return new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAllKeys();
    req.onsuccess = () => {
      db.close();
      resolve((req.result || []).map((k) => String(k)));
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to list stored audio keys.'));
    };
  });
}

/**
 * Converts a Blob into base64 string chunks using 1.5 MB (divisible by 3) slices
 * with async yields so 4GB RAM devices never freeze or hit peak string memory spikes.
 */
async function blobToBase64Chunks(blob: Blob): Promise<string[]> {
  // 1,572,864 bytes is 1.5 MiB and evenly divisible by 3 -> zero internal '=' padding
  const SLICE_BYTES = 1572864;
  const chunks: string[] = [];

  for (let offset = 0; offset < blob.size; offset += SLICE_BYTES) {
    const slice = blob.slice(offset, Math.min(offset + SLICE_BYTES, blob.size));
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // Encode in 32KB sub-blocks to avoid call-stack limits in String.fromCharCode
    const SUB_BLOCK = 32768;
    let binary = '';
    for (let i = 0; i < bytes.length; i += SUB_BLOCK) {
      const sub = bytes.subarray(i, Math.min(i + SUB_BLOCK, bytes.length));
      binary += String.fromCharCode.apply(null, Array.from(sub));
    }
    chunks.push(btoa(binary));
    await yieldToUi();
  }

  return chunks;
}

/**
 * Decodes a base64 string back into a Blob in 1.5 MiB base64 chunks (divisible by 4)
 * with async yields so restoring multiple large podcasts stays smooth on 4GB RAM devices.
 */
async function base64ToBlobChunked(base64: string, mimeType: string): Promise<Blob> {
  const clean = base64.replace(/\s+/g, '');
  // 1,048,576 chars is evenly divisible by 4
  const CHAR_CHUNK = 1048576;
  const byteParts: Uint8Array[] = [];

  for (let offset = 0; offset < clean.length; offset += CHAR_CHUNK) {
    const piece = clean.slice(offset, Math.min(offset + CHAR_CHUNK, clean.length));
    const binary = atob(piece);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    byteParts.push(bytes);
    await yieldToUi();
  }

  return new Blob(byteParts as BlobPart[], { type: mimeType || 'audio/mpeg' });
}

async function putAudioRecord(record: StoredChapterAudio): Promise<void> {
  const db = await openAudioDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error(`Failed to store audio "${record.fileName}".`));
    };
  });
}

/**
 * Exports ONLY the IndexedDB NotebookLM audio files into a downloadable JSON Blob,
 * processing one chapter audio at a time with chunked async reads to avoid freezing low-RAM devices.
 */
export async function exportAudioLibraryChunked(
  onProgress?: (progress: AudioBackupProgress) => void
): Promise<{ blob: Blob; count: number; totalSizeBytes: number }> {
  const keys = await listAudioChapterKeys();
  const total = keys.length;

  if (total === 0) {
    throw new Error('No locally stored audio files found in IndexedDB to export.');
  }

  const exportedAt = new Date().toISOString();
  const jsonParts: BlobPart[] = [];
  let exportedCount = 0;
  let totalSizeBytes = 0;

  // We build the audios array parts first so header counts & sizes are exact
  const audioEntryParts: BlobPart[] = [];

  for (let i = 0; i < total; i++) {
    const key = keys[i];
    const record = await getChapterAudio(key);
    if (!record || !record.blob) continue;

    onProgress?.({
      current: i + 1,
      total,
      fileName: record.fileName || 'Audio file',
      percent: Math.round(((i + 0.3) / total) * 100),
    });

    const b64Chunks = await blobToBase64Chunks(record.blob);
    const sizeBytes = Number(record.sizeBytes) || record.blob.size || 0;
    totalSizeBytes += sizeBytes;

    if (exportedCount > 0) {
      audioEntryParts.push(',');
    }

    const prefix =
      `{"chapterId":${JSON.stringify(record.chapterId)},` +
      `"fileName":${JSON.stringify(record.fileName || 'audio.mp3')},` +
      `"mimeType":${JSON.stringify(record.mimeType || record.blob.type || 'audio/mpeg')},` +
      `"sizeBytes":${sizeBytes},` +
      `"savedAt":${JSON.stringify(record.savedAt || exportedAt)},` +
      `"dataBase64":"`;

    audioEntryParts.push(prefix);
    for (const chunk of b64Chunks) {
      audioEntryParts.push(chunk);
    }
    audioEntryParts.push('"}');

    exportedCount++;
    onProgress?.({
      current: i + 1,
      total,
      fileName: record.fileName || 'Audio file',
      percent: Math.round(((i + 1) / total) * 100),
    });
    await yieldToUi();
  }

  if (exportedCount === 0) {
    throw new Error('No readable audio blobs found in IndexedDB.');
  }

  const header =
    `{"backupType":"vk-pw-topper-audio-library","schemaVersion":1,` +
    `"exportedAt":${JSON.stringify(exportedAt)},` +
    `"audioCount":${exportedCount},"totalSizeBytes":${totalSizeBytes},"audios":[`;

  jsonParts.push(header);
  for (const part of audioEntryParts) {
    jsonParts.push(part);
  }
  jsonParts.push(']}');

  const blob = new Blob(jsonParts, { type: 'application/json' });
  return { blob, count: exportedCount, totalSizeBytes };
}

/**
 * Imports a VK_Topper_Audios_YYYY-MM-DD.json backup file into IndexedDB one audio at a time
 * with chunked base64 decoding and live progress reporting.
 */
export async function importAudioLibraryChunked(
  file: File,
  onProgress?: (progress: AudioBackupProgress) => void
): Promise<{ restored: RestoredAudioMeta[]; totalSizeBytes: number }> {
  const rawText = await file.text();
  await yieldToUi();

  let parsed: {
    backupType?: string;
    audios?: Array<{
      chapterId?: string;
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      savedAt?: string;
      dataBase64?: string;
    }>;
  };

  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('This file is not valid JSON. Please select a VK_Topper_Audios_*.json file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid audio backup file structure.');
  }

  // Helpful guard if user accidentally picked the Progress & Links JSON in the Audio slot
  if (!Array.isArray(parsed.audios)) {
    if ('subjects' in parsed) {
      throw new Error(
        'This looks like a Progress & Links backup (.json). Please import it in Section 1 above.'
      );
    }
    throw new Error(
      'Invalid audio backup file — missing "audios" array. Please choose a VK_Topper_Audios_*.json file.'
    );
  }

  const validEntries = parsed.audios.filter(
    (a) => a && typeof a.chapterId === 'string' && a.chapterId.trim() && typeof a.dataBase64 === 'string'
  );

  if (validEntries.length === 0) {
    throw new Error('No valid audio entries were found in this backup file.');
  }

  const total = validEntries.length;
  const restored: RestoredAudioMeta[] = [];
  let totalSizeBytes = 0;

  for (let i = 0; i < total; i++) {
    const item = validEntries[i];
    const fileName = item.fileName || `Chapter_Audio_${i + 1}.mp3`;
    const mimeType = item.mimeType || 'audio/mpeg';

    onProgress?.({
      current: i + 1,
      total,
      fileName,
      percent: Math.round(((i + 0.25) / total) * 100),
    });

    const blob = await base64ToBlobChunked(item.dataBase64!, mimeType);
    const actualSize = blob.size || Number(item.sizeBytes) || 0;

    await putAudioRecord({
      chapterId: item.chapterId!,
      fileName,
      mimeType,
      sizeBytes: actualSize,
      blob,
      savedAt: item.savedAt || new Date().toISOString(),
    });

    totalSizeBytes += actualSize;
    restored.push({
      chapterId: item.chapterId!,
      fileName,
      mimeType,
      sizeBytes: actualSize,
    });

    onProgress?.({
      current: i + 1,
      total,
      fileName,
      percent: Math.round(((i + 1) / total) * 100),
    });
    await yieldToUi();
  }

  return { restored, totalSizeBytes };
}


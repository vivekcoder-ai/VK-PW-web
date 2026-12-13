/**
 * IndexedDB storage for uploaded DAV Question Paper PDFs in the Paper Vault.
 * Keeps large binary PDF blobs out of localStorage while letting the student
 * preview, download, or re-analyze stored papers across browser reloads.
 */

const DB_NAME = 'vk_pw_paper_vault_db';
const DB_VERSION = 1;
const STORE_NAME = 'vault_pdfs';

export interface StoredVaultPdf {
  sourceId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  savedAt: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'sourceId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open Paper Vault database.'));
  });
}

export async function saveVaultPdf(
  sourceId: string,
  file: File
): Promise<{ fileName: string; sizeBytes: number; mimeType: string }> {
  const db = await openVaultDb();
  const record: StoredVaultPdf = {
    sourceId,
    fileName: file.name,
    mimeType: file.type || 'application/pdf',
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
      reject(tx.error || new Error('Failed to save PDF in Paper Vault.'));
    };
  });
}

export async function getVaultPdf(sourceId: string): Promise<StoredVaultPdf | null> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(sourceId);

      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredVaultPdf | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read PDF from Paper Vault.'));
      };
    });
  } catch {
    return null;
  }
}

export async function listStoredVaultPdfIds(): Promise<string[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();

      req.onsuccess = () => {
        db.close();
        resolve((req.result || []).map((k) => String(k)));
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to list Paper Vault PDFs.'));
      };
    });
  } catch {
    return [];
  }
}

export async function deleteVaultPdf(sourceId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(sourceId);

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to remove PDF from Paper Vault.'));
      };
    });
  } catch {
    // Ignore cleanup errors if IndexedDB is unavailable
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read PDF file.'));
    reader.readAsDataURL(blob);
  });
}

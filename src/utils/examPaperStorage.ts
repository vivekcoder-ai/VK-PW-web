import type { ExamPaperDocCategory } from '../types';

const DB_NAME = 'vk_pw_dav_exam_repo_db';
const DB_VERSION = 1;
const STORE_NAME = 'subject_documents';

export interface ExamRepoDocumentRecord {
  id: string;
  subjectId: string;
  subjectName: string;
  docCategory: ExamPaperDocCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText?: string;
  pageCount?: number;
  blob: Blob;
  uploadedAt: string;
}

export interface ExamRepoDocumentMeta {
  id: string;
  subjectId: string;
  subjectName: string;
  docCategory: ExamPaperDocCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  hasExtractedText: boolean;
  extractedCharCount: number;
  pageCount?: number;
  uploadedAt: string;
}

export interface SubjectRepoCount {
  count: number;
  totalBytes: number;
}

function openExamRepoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_subject', 'subjectId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open DAV exam repository database.'));
  });
}

function toMeta(rec: ExamRepoDocumentRecord): ExamRepoDocumentMeta {
  const textLen = rec.extractedText ? rec.extractedText.trim().length : 0;
  return {
    id: rec.id,
    subjectId: rec.subjectId,
    subjectName: rec.subjectName,
    docCategory: rec.docCategory,
    fileName: rec.fileName,
    mimeType: rec.mimeType,
    sizeBytes: rec.sizeBytes || rec.blob?.size || 0,
    hasExtractedText: textLen >= 120,
    extractedCharCount: textLen,
    pageCount: rec.pageCount,
    uploadedAt: rec.uploadedAt,
  };
}

export async function saveExamRepoDocument(
  record: ExamRepoDocumentRecord
): Promise<ExamRepoDocumentMeta> {
  const db = await openExamRepoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(toMeta(record));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save document to IndexedDB.'));
    };
  });
}

export async function listExamRepoDocsBySubject(
  subjectId: string
): Promise<ExamRepoDocumentMeta[]> {
  const db = await openExamRepoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('by_subject');
    const request = index.openCursor(IDBKeyRange.only(subjectId));
    const items: ExamRepoDocumentMeta[] = [];

    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const rec = cursor.value as ExamRepoDocumentRecord;
        items.push(toMeta(rec));
        cursor.continue();
      } else {
        db.close();
        items.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
        resolve(items);
      }
    };
    request.onerror = () => {
      db.close();
      reject(request.error || new Error('Failed to list subject documents.'));
    };
  });
}

export async function listAllExamRepoCounts(): Promise<Record<string, SubjectRepoCount>> {
  const db = await openExamRepoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.openCursor();
    const counts: Record<string, SubjectRepoCount> = {};

    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const rec = cursor.value as ExamRepoDocumentRecord;
        const sid = rec.subjectId;
        if (!counts[sid]) {
          counts[sid] = { count: 0, totalBytes: 0 };
        }
        counts[sid].count += 1;
        counts[sid].totalBytes += rec.sizeBytes || rec.blob?.size || 0;
        cursor.continue();
      } else {
        db.close();
        resolve(counts);
      }
    };
    request.onerror = () => {
      db.close();
      reject(request.error || new Error('Failed to count stored repository documents.'));
    };
  });
}

export async function getExamRepoDocument(
  id: string
): Promise<ExamRepoDocumentRecord | null> {
  const db = await openExamRepoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as ExamRepoDocumentRecord) || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to load document from IndexedDB.'));
    };
  });
}

export async function deleteExamRepoDocument(id: string): Promise<void> {
  const db = await openExamRepoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete document from IndexedDB.'));
    };
  });
}

/**
 * Yields to the browser event loop so 4GB RAM devices stay responsive
 * while encoding PDF/Image blobs to Base64.
 */
function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// 768 KiB chunk (divisible by 3 so zero mid-stream '=' base64 padding occurs)
const BASE64_CHUNK_BYTES = 786_432;

export async function readBlobAsBase64Async(blob: Blob): Promise<string> {
  const parts: string[] = [];
  let offset = 0;

  while (offset < blob.size) {
    const end = Math.min(offset + BASE64_CHUNK_BYTES, blob.size);
    const buffer = await blob.slice(offset, end).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const subBlock = 0x8000;
    for (let i = 0; i < bytes.length; i += subBlock) {
      const slice = bytes.subarray(i, Math.min(i + subBlock, bytes.length));
      binary += String.fromCharCode(...slice);
    }
    parts.push(btoa(binary));
    offset = end;
    await yieldToMainThread();
  }

  return parts.join('');
}

export function formatDocSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface CompactRepoTextSnippet {
  subjectId: string;
  subjectName: string;
  fileName: string;
  docCategory: ExamPaperDocCategory;
  excerpt: string;
}

/**
 * Reads ONLY lightweight pre-extracted text snippets from IndexedDB for given subject IDs
 * (strictly ignores raw binary blobs so 4GB RAM devices never spike memory).
 */
export async function getCompactRepoTextSnippets(
  subjectIds: string[],
  maxTotalChars = 12000
): Promise<CompactRepoTextSnippet[]> {
  if (!subjectIds || subjectIds.length === 0) return [];
  const wanted = new Set(subjectIds);
  const db = await openExamRepoDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.openCursor();
    const snippets: CompactRepoTextSnippet[] = [];
    let usedChars = 0;

    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor && usedChars < maxTotalChars) {
        const rec = cursor.value as ExamRepoDocumentRecord;
        if (wanted.has(rec.subjectId) && rec.extractedText && rec.extractedText.trim().length >= 80) {
          const remaining = maxTotalChars - usedChars;
          const perDocCap = Math.min(2800, remaining);
          if (perDocCap >= 150) {
            const excerpt = rec.extractedText.trim().slice(0, perDocCap);
            snippets.push({
              subjectId: rec.subjectId,
              subjectName: rec.subjectName,
              fileName: rec.fileName,
              docCategory: rec.docCategory,
              excerpt,
            });
            usedChars += excerpt.length;
          }
        }
        cursor.continue();
      } else {
        db.close();
        resolve(snippets);
      }
    };
    request.onerror = () => {
      db.close();
      reject(request.error || new Error('Failed to read compact text snippets from IndexedDB.'));
    };
  });
}

const REPO_UPDATED_EVENT = 'vk-ecosystem-repo-updated';

export function emitEcosystemRepoUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REPO_UPDATED_EVENT));
  }
}

export function subscribeEcosystemRepoUpdated(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(REPO_UPDATED_EVENT, handler);
  return () => window.removeEventListener(REPO_UPDATED_EVENT, handler);
}


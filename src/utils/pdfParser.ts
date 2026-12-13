import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfExtractionResult {
  extractedText: string;
  pageCount: number;
  pdfBase64?: string;
  usedBinaryFallback: boolean;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Extracts text across all pages of a PDF using PDF.js with progress reporting.
 * If text is sparse (scanned PDF) or text extraction fails, automatically attaches
 * raw PDF base64 so Gemini can read it via inlineData.
 */
export async function extractPdfForGemini(
  file: File,
  onProgress?: (stage: string, percent: number) => void
): Promise<PdfExtractionResult> {
  onProgress?.('Reading PDF file...', 8);
  const arrayBuffer = await file.arrayBuffer();

  let fullText = '';
  let pageCount = 0;

  try {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      onProgress?.(
        `Extracting text from page ${pageNum} of ${pageCount}...`,
        Math.round(12 + (pageNum / pageCount) * 65)
      );
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageStrings = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      fullText += `\n--- Page ${pageNum} ---\n${pageStrings.join(' ')}\n`;
    }
  } catch (err) {
    console.warn('PDF.js text extraction encountered an issue, falling back to raw PDF inlineData:', err);
  }

  const trimmed = fullText.replace(/\s+/g, ' ').trim();
  const isSparse = trimmed.length < 180;

  if (isSparse) {
    onProgress?.('Scanned or image-heavy PDF detected — preparing PDF stream for Gemini Vision...', 82);
    const pdfBase64 = arrayBufferToBase64(arrayBuffer);
    return {
      extractedText: trimmed,
      pageCount,
      pdfBase64,
      usedBinaryFallback: true,
    };
  }

  onProgress?.(`Extracted ${pageCount} pages — sending to Gemini AI...`, 85);
  return {
    extractedText: fullText,
    pageCount,
    usedBinaryFallback: false,
  };
}

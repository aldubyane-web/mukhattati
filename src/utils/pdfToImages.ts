import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_PDF_PAGES = 10;

export interface RenderedPdfImage {
  data: string;
  mimeType: 'image/jpeg';
  name: string;
}

export interface RenderedPdfResult {
  images: RenderedPdfImage[];
  totalPages: number;
  renderedPages: number;
  truncated: boolean;
}

/**
 * Renders a PDF File in the browser using pdf.js into high-legibility JPEG page images.
 * Converts at most the first `maxPages` pages (default 10) and reports truncation.
 */
export async function convertPdfFileToImages(
  file: File,
  maxPages: number = MAX_PDF_PAGES
): Promise<RenderedPdfResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = pdfDoc.numPages;
    const pagesToRender = Math.min(totalPages, maxPages);
    const images: RenderedPdfImage[] = [];
    const baseName = file.name.replace(/\.pdf$/i, '') || 'document';

    for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
      // Target ~1800px on the longest side for crisp Arabic text and decimal digits
      const targetScale = Math.min(2.6, Math.max(1.5, 1800 / maxDim));
      const viewport = page.getViewport({ scale: targetScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error(`تعذر إنشاء لوحة الرسم (Canvas) لتحويل الصفحة ${pageNum} من ملف PDF.`);
      }

      // White background so transparent PDF regions render cleanly in JPEG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      images.push({
        data: dataUrl,
        mimeType: 'image/jpeg',
        name: `${baseName}_صفحة_${pageNum}.jpg`,
      });

      // Release canvas backing memory promptly on multi-page PDFs
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }

    return {
      images,
      totalPages,
      renderedPages: pagesToRender,
      truncated: totalPages > maxPages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

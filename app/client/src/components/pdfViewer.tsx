import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { Spinner } from "@/components/ui/spinner";

// Served with the client, rather than downloaded from a third-party CDN.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// One worker for the whole session, started as soon as this file is loaded.
const worker = new pdfjs.PDFWorker();

// Must be constant: a new object makes react-pdf load the document again.
const DOCUMENT_OPTIONS = {
  worker,
  // Only download the pages that are displayed.
  disableAutoFetch: true,
  disableStream: true,
};

const MAX_PAGE_WIDTH = 800;
const PAGE_MARGIN = 32;
const A4_RATIO = 297 / 210;

// Above 2, the canvas is much slower to draw for no visible difference.
const PIXEL_RATIO = Math.min(window.devicePixelRatio || 1, 2);

/**
 * Only links are interactive. The notes and drawings are part of the page, and
 * attached files must not be downloadable.
 */
const keepLinks = ({ annotations }: { annotations: { subtype?: string }[] }) =>
  annotations.filter(({ subtype }) => subtype === "Link");

/** Position of the vertical coordinate in the destination of a link. */
const TOP_INDEXES: Record<string, number> = {
  XYZ: 3,
  FitH: 2,
  FitBH: 2,
  FitR: 5,
};

/** Distance between the top of the page and the destination, from 0 to 1. */
const getVerticalPosition = (
  page: PDFPageProxy,
  destination: unknown[] | undefined,
): number => {
  const view = (destination?.[1] as { name?: string } | undefined)?.name ?? "";
  const top = destination?.[TOP_INDEXES[view]];
  if (typeof top !== "number") return 0;

  const viewport = page.getViewport({ scale: 1 });
  const [, y] = viewport.convertToViewportPoint(0, top);
  return Math.min(Math.max(y / viewport.height, 0), 1);
};

interface LazyPageProps {
  pageNumber: number;
  width: number;
  ratio: number;
  root: HTMLElement | null;
  /** The first page is displayed: the others can use the bandwidth. */
  canLoad: boolean;
  onRendered: () => void;
}

/** Renders the page once it gets close to the visible area. */
function LazyPage({
  pageNumber,
  width,
  ratio,
  root,
  canLoad,
  onRendered,
}: LazyPageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(pageNumber === 1);

  useEffect(() => {
    if (isNear || !canLoad || !ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setIsNear(true);
      },
      { root, rootMargin: "100% 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isNear, canLoad, root]);

  const placeholder = (
    <div
      className="flex items-center justify-center bg-slate-800/50 animate-pulse"
      style={{ width, height: width * ratio }}
    >
      <Spinner className="h-8 w-8 text-primary/50" />
    </div>
  );

  return (
    <div
      ref={ref}
      data-pdf-page={pageNumber}
      className="mb-6 shadow-xl rounded-lg overflow-hidden bg-white"
    >
      {isNear ? (
        <Page
          pageNumber={pageNumber}
          width={width}
          devicePixelRatio={PIXEL_RATIO}
          renderTextLayer={false}
          renderAnnotationLayer
          filterAnnotations={keepLinks}
          loading={placeholder}
          onRenderSuccess={onRendered}
          onRenderError={onRendered}
        />
      ) : (
        placeholder
      )}
    </div>
  );
}

interface PdfViewerProps {
  url: string;
  onPageCount: (count: number) => void;
}

export function PdfViewer({ url, onPageCount }: PdfViewerProps) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [ratio, setRatio] = useState(A4_RATIO);
  const [isFirstRendered, setIsFirstRendered] = useState(false);
  const onRendered = useCallback(() => setIsFirstRendered(true), []);

  const width = useMemo(
    () =>
      container
        ? Math.min(
            container.getBoundingClientRect().width - PAGE_MARGIN,
            MAX_PAGE_WIDTH,
          )
        : 0,
    [container],
  );

  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const documentRef = useRef<HTMLDivElement>(null);

  // react-pdf only keeps the first version of this function: it must not use
  // any state.
  const onItemClick = useCallback(
    async ({ dest, pageNumber }: { dest?: unknown; pageNumber: number }) => {
      const page = await pdfRef.current?.getPage(pageNumber);
      const scroller = documentRef.current?.parentElement;
      const target = scroller?.querySelector(`[data-pdf-page="${pageNumber}"]`);
      if (!page || !scroller || !target) return;

      const { top, height } = target.getBoundingClientRect();
      const position = getVerticalPosition(
        page,
        Array.isArray(dest) ? dest : undefined,
      );
      scroller.scrollBy({
        top: top - scroller.getBoundingClientRect().top + height * position,
      });
    },
    [],
  );

  const onLoadSuccess = useCallback(
    async (pdf: PDFDocumentProxy) => {
      pdfRef.current = pdf;
      // Gives the pages that are not rendered yet their likely height.
      const { width, height } = (await pdf.getPage(1)).getViewport({
        scale: 1,
      });
      setRatio(height / width);
      setNumPages(pdf.numPages);
      onPageCount(pdf.numPages);
    },
    [onPageCount],
  );

  return (
    <div
      className="flex-1 overflow-y-auto custom-scrollbar rounded-lg bg-slate-950 p-4 sm:p-8"
      ref={setContainer}
    >
      <Document
        file={url}
        options={DOCUMENT_OPTIONS}
        inputRef={documentRef}
        onItemClick={onItemClick}
        externalLinkTarget="_blank"
        onLoadSuccess={onLoadSuccess}
        loading={
          <div className="flex items-center justify-center h-full w-full py-20">
            <Spinner className="h-8 w-8 text-primary" />
          </div>
        }
        error={
          <div className="text-center text-destructive py-10">
            Impossible de charger le PDF.
          </div>
        }
        className="flex flex-col items-center"
      >
        {width > 0 &&
          Array.from({ length: numPages }, (_, index) => (
            <LazyPage
              key={index}
              pageNumber={index + 1}
              width={width}
              ratio={ratio}
              root={container}
              canLoad={isFirstRendered}
              onRendered={onRendered}
            />
          ))}
      </Document>
    </div>
  );
}

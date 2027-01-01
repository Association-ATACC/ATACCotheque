import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  type PDFObject,
} from "pdf-lib";

/** A place in the document, without anything coming from the original file. */
export type Destination = {
  pageIndex: number;
  view: string;
  coordinates: (number | null)[];
};

/** How to display the page, and how many coordinates it takes. */
const VIEWS = new Map([
  ["XYZ", 3],
  ["Fit", 0],
  ["FitH", 1],
  ["FitV", 1],
  ["FitR", 4],
  ["FitB", 0],
  ["FitBH", 1],
  ["FitBV", 1],
]);

const readText = (value: unknown): string | undefined =>
  value instanceof PDFString ||
  value instanceof PDFHexString ||
  value instanceof PDFName
    ? value.decodeText()
    : undefined;

/** Reads the names given to places of the document, in both existing formats. */
const readNamedDestinations = (pdf: PDFDocument): Map<string, PDFObject> => {
  const named = new Map<string, PDFObject>();

  const oldFormat = pdf.catalog.lookup(PDFName.of("Dests"));
  if (oldFormat instanceof PDFDict) {
    for (const [name, value] of oldFormat.entries()) {
      named.set(name.decodeText(), value);
    }
  }

  const names = pdf.catalog.lookup(PDFName.of("Names"));
  const root =
    names instanceof PDFDict ? names.lookup(PDFName.of("Dests")) : undefined;
  const nodes: unknown[] = [root];
  // A malicious file can contain a loop.
  const visited = new Set<unknown>();
  while (nodes.length > 0) {
    const node = nodes.pop();
    if (!(node instanceof PDFDict) || visited.has(node)) continue;
    visited.add(node);

    const entries = node.lookup(PDFName.of("Names"));
    if (entries instanceof PDFArray) {
      for (let index = 0; index + 1 < entries.size(); index += 2) {
        const name = readText(entries.lookup(index));
        if (name !== undefined) named.set(name, entries.get(index + 1));
      }
    }
    const children = node.lookup(PDFName.of("Kids"));
    if (children instanceof PDFArray) {
      for (let index = 0; index < children.size(); index++) {
        nodes.push(children.lookup(index));
      }
    }
  }
  return named;
};

/** Returns a function that finds where an internal link of the PDF goes. */
export const createDestinationReader = (pdf: PDFDocument) => {
  const named = readNamedDestinations(pdf);
  const pageIndexes = new Map<PDFRef, number>(
    pdf.getPages().map((page, index) => [page.ref, index]),
  );

  return (link: PDFDict): Destination | undefined => {
    let target = link.lookup(PDFName.of("Dest"));
    const action = link.lookup(PDFName.of("A"));
    if (
      !target &&
      action instanceof PDFDict &&
      readText(action.lookup(PDFName.of("S"))) === "GoTo"
    ) {
      target = action.lookup(PDFName.of("D"));
    }

    const name = readText(target);
    if (name !== undefined) target = pdf.context.lookup(named.get(name));
    if (target instanceof PDFDict) target = target.lookup(PDFName.of("D"));
    if (!(target instanceof PDFArray) || target.size() < 2) return undefined;

    const page = target.get(0);
    const pageIndex =
      page instanceof PDFRef ? pageIndexes.get(page) : undefined;
    const view = readText(target.lookup(1));
    const coordinateCount = view === undefined ? undefined : VIEWS.get(view);
    if (
      pageIndex === undefined ||
      view === undefined ||
      coordinateCount === undefined
    ) {
      return undefined;
    }

    const destination = target;
    const coordinates = Array.from({ length: coordinateCount }, (_, index) => {
      const value =
        index + 2 < destination.size()
          ? destination.lookup(index + 2)
          : undefined;
      return value instanceof PDFNumber ? value.asNumber() : null;
    });
    return { pageIndex, view, coordinates };
  };
};

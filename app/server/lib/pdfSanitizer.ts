import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
} from "pdf-lib";
import {
  createDestinationReader,
  type Destination,
} from "./pdfDestinations.js";

const MAX_PAGES = 500;

/**
 * Everything that is not listed here is removed, rather than looking for what
 * is dangerous: a PDF has many ways to run JavaScript, launch a program, or
 * carry a file, and new ones would be missed.
 */
const ALLOWED_PAGE_KEYS = new Set([
  "Type",
  // Can define the size or the resources of the page. It is used and then
  // removed by copyPages.
  "Parent",
  "Contents",
  "Resources",
  "MediaBox",
  "CropBox",
  "Rotate",
  "UserUnit",
  "Group",
]);

/** Handwritten notes, highlights, stamps, form fields and links. */
const ALLOWED_ANNOTATIONS = new Set([
  "Circle",
  "FreeText",
  "Highlight",
  "Ink",
  "Line",
  "Link",
  "PolyLine",
  "Polygon",
  "Square",
  "Squiggly",
  "Stamp",
  "StrikeOut",
  "Text",
  "Underline",
  "Widget",
]);

/** What is needed to draw an annotation. None of them can hold an action. */
const ALLOWED_ANNOTATION_KEYS = new Set([
  "Type",
  "Subtype",
  "Rect",
  "F",
  "AP",
  "AS",
  "BS",
  "Border",
  "C",
  "CA",
  "Contents",
  "DA",
  "IC",
  "InkList",
  "L",
  "LE",
  "Q",
  "QuadPoints",
  "RD",
  "Vertices",
]);

const nameOf = (value: unknown): string | undefined =>
  value instanceof PDFName ? value.decodeText() : undefined;

const keepOnly = (dict: PDFDict, allowedKeys: Set<string>) => {
  for (const key of dict.keys()) {
    if (!allowedKeys.has(key.decodeText())) dict.delete(key);
  }
};

/** The address of a link to a website, or undefined for any other action. */
const readWebLink = (annotation: PDFDict): string | undefined => {
  const action = annotation.lookup(PDFName.of("A"));
  if (!(action instanceof PDFDict)) return undefined;
  if (nameOf(action.lookup(PDFName.of("S"))) !== "URI") return undefined;

  const uri = action.lookup(PDFName.of("URI"));
  if (!(uri instanceof PDFString || uri instanceof PDFHexString)) {
    return undefined;
  }
  try {
    const url = new URL(uri.decodeText());
    return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
};

type SanitizedAnnotation = {
  annotation: PDFDict;
  /** Set once the pages are copied, as it refers to one of them. */
  destination?: Destination;
};

/** Returns undefined when the annotation cannot be kept. */
const sanitizeAnnotation = (
  annotation: unknown,
  readDestination: (link: PDFDict) => Destination | undefined,
): SanitizedAnnotation | undefined => {
  if (!(annotation instanceof PDFDict)) return undefined;

  const subtype = nameOf(annotation.lookup(PDFName.of("Subtype")));
  if (!subtype || !ALLOWED_ANNOTATIONS.has(subtype)) return undefined;

  const isLink = subtype === "Link";
  const webLink = isLink ? readWebLink(annotation) : undefined;
  const destination =
    isLink && !webLink ? readDestination(annotation) : undefined;
  if (isLink && !webLink && !destination) return undefined;

  keepOnly(annotation, ALLOWED_ANNOTATION_KEYS);
  if (subtype === "Widget") {
    // Without its form, a field is only the drawing of its value.
    annotation.set(PDFName.of("Subtype"), PDFName.of("Stamp"));
  }
  if (webLink) {
    annotation.set(
      PDFName.of("A"),
      annotation.context.obj({ S: "URI", URI: PDFString.of(webLink) }),
    );
  }
  return { annotation, destination };
};

/**
 * Rebuilds a PDF with only the visible content of its pages: no JavaScript, no
 * attached file, and no action other than links to websites and to pages.
 */
export const sanitizePdf = async (
  pdf: Uint8Array,
  configure?: (sanitized: PDFDocument, original: PDFDocument) => void,
): Promise<Uint8Array> => {
  const original = await PDFDocument.load(pdf, { ignoreEncryption: true });
  if (original.getPageCount() > MAX_PAGES) {
    throw new Error("PDF trop volumineux");
  }

  const originalPages = original.getPages();
  const readDestination = createDestinationReader(original);

  // An annotation can be used by several pages, and is only readable once.
  const alreadySanitized = new Map<unknown, SanitizedAnnotation | undefined>();
  const sanitizeOnce = (annotation: unknown) => {
    if (!alreadySanitized.has(annotation)) {
      alreadySanitized.set(
        annotation,
        sanitizeAnnotation(annotation, readDestination),
      );
    }
    return alreadySanitized.get(annotation);
  };

  // Cleaned before the copy, which takes everything the pages refer to.
  const annotationsByPage = originalPages.map(({ node }) => {
    const annotations = node.lookup(PDFName.of("Annots"));
    if (!(annotations instanceof PDFArray)) return [];
    return annotations
      .asArray()
      .map((item) => sanitizeOnce(original.context.lookup(item)))
      .filter((item) => item !== undefined);
  });
  originalPages.forEach(({ node }, index) => {
    keepOnly(node, ALLOWED_PAGE_KEYS);
    const annotations = annotationsByPage[index].map((item) => item.annotation);
    if (annotations.length > 0) {
      node.set(PDFName.of("Annots"), original.context.obj(annotations));
    }
  });

  const sanitized = await PDFDocument.create();
  const pages = await sanitized.copyPages(original, original.getPageIndices());
  pages.forEach((page) => sanitized.addPage(page));

  pages.forEach(({ node }, index) => {
    const copies = node.lookup(PDFName.of("Annots"));
    if (!(copies instanceof PDFArray)) return;
    annotationsByPage[index].forEach(({ destination }, position) => {
      const copy = copies.lookup(position);
      if (!destination || !(copy instanceof PDFDict)) return;
      const { pageIndex, view, coordinates } = destination;
      copy.set(
        PDFName.of("Dest"),
        sanitized.context.obj([pages[pageIndex].ref, view, ...coordinates]),
      );
    });
  });

  configure?.(sanitized, original);
  return sanitized.save();
};

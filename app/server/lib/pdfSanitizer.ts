import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
} from "pdf-lib";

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

/** Returns whether the annotation can be kept. */
const sanitizeAnnotation = (annotation: unknown): annotation is PDFDict => {
  if (!(annotation instanceof PDFDict)) return false;

  const subtype = nameOf(annotation.lookup(PDFName.of("Subtype")));
  if (!subtype || !ALLOWED_ANNOTATIONS.has(subtype)) return false;

  const webLink = subtype === "Link" ? readWebLink(annotation) : undefined;
  if (subtype === "Link" && !webLink) return false;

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
  return true;
};

/**
 * Rebuilds a PDF with only the visible content of its pages: no JavaScript, no
 * action other than links to websites, no attached file.
 */
export const sanitizePdf = async (
  pdf: Uint8Array,
  configure?: (sanitized: PDFDocument, original: PDFDocument) => void,
): Promise<Uint8Array> => {
  const original = await PDFDocument.load(pdf, { ignoreEncryption: true });
  if (original.getPageCount() > MAX_PAGES) {
    throw new Error("PDF trop volumineux");
  }

  // Cleaned before the copy, which takes everything the pages refer to.
  for (const { node } of original.getPages()) {
    const annotations = node.lookup(PDFName.of("Annots"));
    const keptAnnotations =
      annotations instanceof PDFArray
        ? annotations
            .asArray()
            .map((item) => original.context.lookup(item))
            .filter(sanitizeAnnotation)
        : [];

    keepOnly(node, ALLOWED_PAGE_KEYS);
    if (keptAnnotations.length > 0) {
      node.set(PDFName.of("Annots"), original.context.obj(keptAnnotations));
    }
  }

  const sanitized = await PDFDocument.create();
  const pages = await sanitized.copyPages(original, original.getPageIndices());
  pages.forEach((page) => sanitized.addPage(page));
  configure?.(sanitized, original);
  return sanitized.save();
};

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFObject,
} from "pdf-lib";
import { sanitizePdf } from "./pdfSanitizer.js";

const PAGE_SIZE = [0, 0, 400, 300];

/** A PDF with something to remove in every place that can hold an action. */
const createMaliciousPdf = async (): Promise<Uint8Array> => {
  const pdf = await PDFDocument.create();
  const { context, catalog } = pdf;
  const page = pdf.addPage();
  page.drawText("Exercice 1");

  const script = (name: string) =>
    context.obj({ S: "JavaScript", JS: PDFString.of(`EVIL_${name}`) });
  const annotation = (content: Record<string, any>) =>
    context.register(context.obj({ Type: "Annot", ...content }));
  const rectangle = [0, 0, 50, 50];
  const drawing = context.register(
    context.stream("0 0 m 50 50 l S", { Subtype: "Form", BBox: rectangle }),
  );
  const file = context.register(context.stream("EVIL_FILE"));
  const field = context.register(
    context.obj({ FT: "Btn", AA: { K: script("FIELD") } }),
  );

  catalog.set(PDFName.of("OpenAction"), script("OPEN"));
  pdf.addJavaScript("script", "EVIL_DOCUMENT");
  await pdf.attach(Buffer.from("EVIL_ATTACHMENT"), "virus.exe");

  // Inherited by the page, which must keep its size
  page.node.delete(PDFName.of("MediaBox"));
  catalog.Pages().set(PDFName.of("MediaBox"), context.obj(PAGE_SIZE));

  page.node.set(PDFName.of("AA"), context.obj({ O: script("PAGE") }));
  page.node.set(
    PDFName.of("Annots"),
    context.obj([
      annotation({ Subtype: "Link", Rect: rectangle, A: script("LINK") }),
      annotation({
        Subtype: "Link",
        Rect: rectangle,
        A: { S: "Launch", F: PDFString.of("EVIL_LAUNCH") },
      }),
      annotation({
        Subtype: "Link",
        Rect: rectangle,
        A: { S: "URI", URI: PDFString.of("javascript:EVIL_URI()") },
      }),
      annotation({
        Subtype: "Link",
        Rect: rectangle,
        A: {
          S: "URI",
          URI: PDFString.of("https://example.org/kept"),
          Next: script("NEXT"),
        },
      }),
      annotation({
        Subtype: "FileAttachment",
        Rect: rectangle,
        FS: { EF: { F: file } },
      }),
      annotation({
        Subtype: "Widget",
        Rect: rectangle,
        Parent: field,
        AP: { N: drawing },
      }),
      annotation({
        Subtype: "Ink",
        Rect: rectangle,
        AP: { N: drawing },
        Contents: PDFString.of("NOTE_KEPT"),
      }),
    ]),
  );
  return pdf.save();
};

/** Every key and text of the file, including what the pages do not use. */
const readEverything = (pdf: PDFDocument): string => {
  const found: string[] = [];
  const visit = (object: PDFObject | undefined) => {
    if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        found.push(key.toString());
        visit(value);
      }
    } else if (object instanceof PDFArray) {
      object.asArray().forEach(visit);
    } else if (object instanceof PDFRawStream) {
      visit(object.dict);
      found.push(Buffer.from(object.contents).toString("latin1"));
    } else if (object && !(object instanceof PDFRef)) {
      found.push(object.toString());
    }
  };
  pdf.context.enumerateIndirectObjects().forEach(([, object]) => visit(object));
  return found.join("\n");
};

const DANGEROUS =
  /EVIL_|\/(JavaScript|JS|AA|OpenAction|Launch|EmbeddedFile|EF)\b/;

test("removes scripts, actions and files, and keeps the content", async () => {
  const malicious = await createMaliciousPdf();
  assert.match(
    readEverything(await PDFDocument.load(malicious)),
    DANGEROUS,
    "the test file must be dangerous",
  );

  const sanitized = await PDFDocument.load(await sanitizePdf(malicious));
  const content = readEverything(sanitized);

  assert.doesNotMatch(content, DANGEROUS);
  assert.match(content, /example\.org\/kept/);
  assert.match(content, /NOTE_KEPT/);
  assert.equal(sanitized.getPageCount(), 1);
  assert.deepEqual(sanitized.getPage(0).getSize(), { width: 400, height: 300 });
});

test("rejects a PDF with too many pages", async () => {
  const pdf = await PDFDocument.create();
  for (let page = 0; page < 501; page++) pdf.addPage();
  await assert.rejects(sanitizePdf(await pdf.save()), /trop volumineux/);
});

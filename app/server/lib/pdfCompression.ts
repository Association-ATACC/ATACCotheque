import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";

const QPDF_TIMEOUT_MS = 5 * 60 * 1000;

// Below this gain, the file is left as it is.
const MAX_SIZE_RATIO = 0.9;

/** qpdf succeeded, but had to repair something in the file. */
const QPDF_WARNINGS = 3;

/** Resolves to true when qpdf has reported warnings. */
const runQpdf = (args: string[]) =>
  new Promise<boolean>((resolve, reject) => {
    const qpdf = spawn("qpdf", args, {
      stdio: ["ignore", "ignore", "pipe"],
      timeout: QPDF_TIMEOUT_MS,
    });
    let stderr = "";
    qpdf.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-1000);
    });
    qpdf.on("error", reject);
    qpdf.on("close", (code) => {
      if (code === 0 || code === QPDF_WARNINGS) {
        return resolve(code === QPDF_WARNINGS);
      }
      reject(new Error(`qpdf exited with code ${code}: ${stderr.trim()}`));
    });
  });

const countPages = async (pdf: Uint8Array): Promise<number> => {
  const document = await PDFDocument.load(pdf, { ignoreEncryption: true });
  return document.getPageCount();
};

/**
 * Converts the images stored without loss to JPEG, which is what makes scans
 * heavy. Text, drawings, and images that are already in JPEG are not changed.
 *
 * Returns null when there is not enough to gain.
 */
const compressPdf = async (pdf: Uint8Array): Promise<Uint8Array | null> => {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "ataccotheque-pdf-"));
  try {
    const input = path.join(workDir, "input.pdf");
    const output = path.join(workDir, "output.pdf");
    await fs.writeFile(input, pdf);
    const hasWarnings = await runQpdf([
      "--optimize-images",
      "--object-streams=generate",
      input,
      output,
    ]);

    const { size } = await fs.stat(output);
    if (size > pdf.length * MAX_SIZE_RATIO) return null;

    const compressed = await fs.readFile(output);
    if (
      hasWarnings &&
      (await countPages(compressed)) !== (await countPages(pdf))
    ) {
      throw new Error("The compressed file has lost pages");
    }
    return compressed;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
};

/** Compresses the file, or returns it unchanged if that fails or is useless. */
export const compressPdfIfPossible = async (
  pdf: Uint8Array,
): Promise<Uint8Array> => {
  try {
    return (await compressPdf(pdf)) ?? pdf;
  } catch (error) {
    console.error(
      "PDF compression failed, keeping the original:",
      error instanceof Error ? error.message : error,
    );
    return pdf;
  }
};

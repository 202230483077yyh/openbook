import { createHash } from "crypto";
import { readFileSync, copyFileSync, mkdirSync, existsSync } from "fs";
import { join, basename } from "path";
import type { Paper } from "@openbook/shared";
import type { PaperRepository } from "../database/repositories.js";

/**
 * Paper import service.
 * Handles PDF import: hash, deduplicate, copy to storage, write to DB.
 * @see Design Doc §19 — MVP: drag PDF -> parse -> index
 */
export class PaperImportService {
  constructor(
    private paperRepo: PaperRepository,
    private storagePath: string
  ) {
    // Ensure storage directories exist
    const pdfDir = join(this.storagePath, "pdfs");
    if (!existsSync(pdfDir)) {
      mkdirSync(pdfDir, { recursive: true });
    }
  }

  /**
   * Import a PDF file into the library.
   * Returns existing paper if already imported (by SHA256).
   */
  async importPdf(sourcePath: string): Promise<Paper> {
    // 1. Compute SHA256
    const fileBuffer = readFileSync(sourcePath);
    const sha256 = createHash("sha256").update(fileBuffer).digest("hex");

    // 2. Check for duplicate
    const existing = this.paperRepo.getBySha256(sha256);
    if (existing) {
      console.log(`Paper already imported: ${existing.id} (${sha256.slice(0, 8)}...)`);
      return existing;
    }

    // 3. Copy PDF to storage
    const filename = `${sha256.slice(0, 16)}_${sanitizeFilename(basename(sourcePath))}`;
    const destPath = join(this.storagePath, "pdfs", filename);

    if (!existsSync(destPath)) {
      copyFileSync(sourcePath, destPath);
    }

    // 4. Extract basic metadata from filename (Phase 1 will use GROBID)
    const title = basename(sourcePath, ".pdf").replace(/[_-]/g, " ");

    // 5. Insert into database
    const paper = this.paperRepo.insert({
      sha256,
      title,
      authorsJson: null,
      year: null,
      venue: null,
      abstract: null,
      pdfPath: destPath,
      parserVersion: null,
    });

    console.log(`Imported paper: ${paper.id} — ${title}`);
    return paper;
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
}

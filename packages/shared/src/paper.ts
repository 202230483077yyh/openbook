/**
 * Paper-related types.
 * @see Design Doc §7.4, §11.1
 */

export type SectionNode = {
  id: string;
  parentId: string | null;
  title: string;
  level: number;
  orderIndex: number;
  pageStart: number | null;
  pageEnd: number | null;
};

export type FigureRef = {
  id: string;
  label: string;
  caption: string;
  page: number;
  bboxJson?: string;
};

export type TableRef = {
  id: string;
  label: string;
  caption: string;
  page: number;
  bboxJson?: string;
};

export type EquationRef = {
  id: string;
  label: string;
  page: number;
};

export type ReferenceRef = {
  id: string;
  order: number;
  rawText: string;
  title?: string;
  authors?: string[];
  year?: number;
  venue?: string;
  doi?: string;
};

/**
 * Paper Manifest — the stable per-paper prefix for prompt construction.
 * @see Design Doc §7.4
 */
export type PaperManifest = {
  paperId: string;
  contentHash: string;
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  abstract: string;
  sectionTree: SectionNode[];
  figures: FigureRef[];
  tables: TableRef[];
  equations: EquationRef[];
  references: ReferenceRef[];
  parserVersion: string;
};

/**
 * Paper record stored in SQLite.
 */
export type Paper = {
  id: string;
  sha256: string;
  title: string | null;
  authorsJson: string | null;
  year: number | null;
  venue: string | null;
  abstract: string | null;
  importedAt: string;
  parserVersion: string | null;
  manifestHash: string | null;
};

/**
 * Paper chunk — a paragraph or block extracted from a paper.
 */
export type PaperChunk = {
  id: string;
  paperId: string;
  sectionId: string | null;
  kind: string;
  page: number | null;
  bboxJson: string | null;
  text: string;
  textHash: string;
  tokenCount: number | null;
  embeddingId: string | null;
};

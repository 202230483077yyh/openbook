/**
 * Session and message types.
 * @see Design Doc §7.5, §11.1
 */

export type Session = {
  id: string;
  paperId: string | null;
  workspaceId: string | null;
  provider: string | null;
  model: string | null;
  startedAt: string;
  updatedAt: string;
  summaryHash: string | null;
  cacheMode: "quick_ask" | "deep_reading" | "literature_review";
};

export type Message = {
  id: string;
  sessionId: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  createdAt: string;
  contextPackId: string | null;
  usageJson: string | null;
};

/**
 * Session Summary — compressed representation of conversation history.
 * @see Design Doc §7.5
 */
export type Fact = { claim: string; evidenceRef: string };
export type Question = { text: string; status: "open" | "resolved" };
export type Hypothesis = { text: string; reason: string };
export type NoteRef = { noteId: string; title: string };

export type SessionSummary = {
  sessionId: string;
  paperId: string;
  userGoal: string;
  confirmedFacts: Fact[];
  openQuestions: Question[];
  rejectedHypotheses: Hypothesis[];
  createdNotes: NoteRef[];
  lastCompactedAt: string;
  summaryVersion: string;
};

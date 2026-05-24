import { useEffect } from "react";
import { useAppStore } from "../stores/app-store";
import { ChatPanel } from "./ChatPanel";
import { FileText, ArrowLeft } from "lucide-react";
import type { Paper } from "@openbook/shared";

export function Reader() {
  const {
    papers,
    selectedPaperId,
    currentSession,
    createSession,
    setView,
  } = useAppStore();

  const paper: Paper | undefined = papers.find((p) => p.id === selectedPaperId);

  // Auto-create session when entering reader
  useEffect(() => {
    if (selectedPaperId && !currentSession) {
      createSession(selectedPaperId);
    }
  }, [selectedPaperId, currentSession, createSession]);

  if (!paper) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <FileText size={48} className="mx-auto mb-4 text-gray-300" />
          <p className="text-gray-500">Select a paper from the library</p>
          <button
            onClick={() => setView("library")}
            className="mt-4 text-sm text-primary-600 hover:text-primary-700"
          >
            Go to Library
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Paper header */}
      <div className="border-b px-6 py-3 flex items-center gap-3 shrink-0">
        <button
          onClick={() => setView("library")}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0">
          <h2 className="font-semibold text-sm truncate">
            {paper.title || "Untitled Paper"}
          </h2>
          {paper.year && (
            <p className="text-xs text-gray-500">{paper.year}</p>
          )}
        </div>
      </div>

      {/* Content area: PDF viewer (placeholder) + Chat panel */}
      <div className="flex-1 flex overflow-hidden">
        {/* PDF Viewer placeholder — Phase 1 will integrate PDF.js */}
        <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900/50">
          <div className="text-center p-8">
            <FileText size={64} className="mx-auto mb-4 text-gray-300 dark:text-gray-600" />
            <p className="text-gray-500 dark:text-gray-400 text-sm">
              PDF Viewer
            </p>
            <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">
              Coming in Phase 1 (PDF.js integration)
            </p>
          </div>
        </div>

        {/* Chat panel */}
        <div className="w-[420px] border-l shrink-0">
          <ChatPanel />
        </div>
      </div>
    </div>
  );
}

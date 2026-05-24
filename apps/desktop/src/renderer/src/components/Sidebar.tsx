import { useAppStore } from "../stores/app-store";
import {
  BookOpen,
  Library as LibraryIcon,
  Settings,
  PanelLeftClose,
} from "lucide-react";

export function Sidebar() {
  const {
    papers,
    selectedPaperId,
    selectPaper,
    currentView,
    setView,
    toggleSidebar,
  } = useAppStore();

  return (
    <aside className="w-64 border-r bg-gray-50 dark:bg-gray-900 flex flex-col pt-10 shrink-0">
      {/* Navigation */}
      <nav className="px-3 py-2 space-y-1">
        <button
          onClick={() => setView("library")}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors no-drag ${
            currentView === "library"
              ? "bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
              : "text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
          }`}
        >
          <LibraryIcon size={16} />
          Library
        </button>
        <button
          onClick={() => setView("settings")}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors no-drag ${
            currentView === "settings"
              ? "bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
              : "text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
          }`}
        >
          <Settings size={16} />
          Settings
        </button>
      </nav>

      {/* Divider */}
      <div className="mx-3 my-2 border-t" />

      {/* Paper list */}
      <div className="flex-1 overflow-y-auto px-3 py-1">
        <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider px-3 mb-2">
          Papers
        </h3>
        {papers.length === 0 ? (
          <p className="text-xs text-gray-400 dark:text-gray-500 px-3">
            Drop a PDF to get started
          </p>
        ) : (
          <div className="space-y-0.5">
            {papers.map((paper) => (
              <button
                key={paper.id}
                onClick={() => selectPaper(paper.id)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors no-drag ${
                  selectedPaperId === paper.id
                    ? "bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
                    : "text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                }`}
              >
                <BookOpen size={14} className="shrink-0" />
                <span className="truncate">
                  {paper.title || "Untitled Paper"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Collapse button */}
      <div className="p-3 border-t">
        <button
          onClick={toggleSidebar}
          className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 no-drag"
        >
          <PanelLeftClose size={14} />
          Collapse
        </button>
      </div>
    </aside>
  );
}

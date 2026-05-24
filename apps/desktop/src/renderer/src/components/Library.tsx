import { useCallback } from "react";
import { useAppStore } from "../stores/app-store";
import { Upload, FileText, Trash2 } from "lucide-react";

export function Library() {
  const { papers, importPaper, selectPaper, deletePaper } = useAppStore();

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files).filter((f) =>
        f.name.toLowerCase().endsWith(".pdf")
      );
      for (const file of files) {
        await importPaper(file.path);
      }
    },
    [importPaper]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleImportClick = useCallback(async () => {
    const filePaths = await window.openbook.dialog.openFile();
    for (const path of filePaths) {
      await importPaper(path);
    }
  }, [importPaper]);

  return (
    <div
      className="h-full flex flex-col p-6"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Library</h1>
        <button
          onClick={handleImportClick}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm"
        >
          <Upload size={16} />
          Import PDF
        </button>
      </div>

      {/* Paper grid or empty state */}
      {papers.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center p-12 border-2 border-dashed rounded-2xl max-w-md">
            <Upload size={48} className="mx-auto mb-4 text-gray-400" />
            <h2 className="text-lg font-semibold mb-2">Import your first paper</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Drag and drop a PDF here, or click the Import button above.
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Supported: PDF files
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto">
          {papers.map((paper) => (
            <div
              key={paper.id}
              className="border rounded-xl p-4 hover:border-primary-300 hover:shadow-sm transition-all cursor-pointer group"
              onClick={() => selectPaper(paper.id)}
            >
              <div className="flex items-start gap-3">
                <FileText
                  size={36}
                  className="text-primary-500 shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-sm leading-tight mb-1 line-clamp-2">
                    {paper.title || "Untitled Paper"}
                  </h3>
                  {paper.year && (
                    <p className="text-xs text-gray-500">{paper.year}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">
                    Imported {new Date(paper.importedAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deletePaper(paper.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-all"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect } from "react";
import { useAppStore } from "./stores/app-store";
import { Sidebar } from "./components/Sidebar";
import { Library } from "./components/Library";
import { Reader } from "./components/Reader";
import { Settings } from "./components/Settings";

export function App() {
  const { currentView, loadPapers, sidebarOpen } = useAppStore();

  useEffect(() => {
    loadPapers();
  }, [loadPapers]);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Title bar drag region (macOS) */}
      <div className="drag-region fixed top-0 left-0 right-0 h-8 z-50" />

      {/* Sidebar */}
      {sidebarOpen && <Sidebar />}

      {/* Main content */}
      <main className="flex-1 overflow-hidden pt-8">
        {currentView === "library" && <Library />}
        {currentView === "reader" && <Reader />}
        {currentView === "settings" && <Settings />}
      </main>
    </div>
  );
}

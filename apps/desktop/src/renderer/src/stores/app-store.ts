import { create } from "zustand";
import type { Paper, Session, Message } from "@openbook/shared";

interface AppState {
  // Papers
  papers: Paper[];
  selectedPaperId: string | null;
  loadPapers: () => Promise<void>;
  importPaper: (filePath: string) => Promise<Paper>;
  selectPaper: (id: string | null) => void;
  deletePaper: (id: string) => Promise<void>;

  // Sessions
  sessions: Session[];
  currentSession: Session | null;
  createSession: (paperId: string | null) => Promise<Session>;
  loadSessions: () => Promise<void>;
  setCurrentSession: (session: Session | null) => void;

  // Messages
  messages: Message[];
  loadMessages: (sessionId: string) => Promise<void>;

  // Chat
  isStreaming: boolean;
  streamingContent: string;
  sendMessage: (text: string, selectedText?: string) => Promise<void>;

  // UI
  currentView: "library" | "reader" | "settings";
  setView: (view: "library" | "reader" | "settings") => void;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  // Papers
  papers: [],
  selectedPaperId: null,

  loadPapers: async () => {
    const papers = await window.openbook.paper.list();
    set({ papers });
  },

  importPaper: async (filePath: string) => {
    const paper = await window.openbook.paper.import(filePath);
    await get().loadPapers();
    return paper;
  },

  selectPaper: (id: string | null) => {
    set({ selectedPaperId: id });
    if (id) {
      set({ currentView: "reader" });
    }
  },

  deletePaper: async (id: string) => {
    await window.openbook.paper.delete(id);
    if (get().selectedPaperId === id) {
      set({ selectedPaperId: null, currentView: "library" });
    }
    await get().loadPapers();
  },

  // Sessions
  sessions: [],
  currentSession: null,

  createSession: async (paperId: string | null) => {
    const session = await window.openbook.session.create({
      paperId,
      provider: null,
      model: null,
      cacheMode: "deep_reading",
    });
    set({ currentSession: session, messages: [] });
    return session;
  },

  loadSessions: async () => {
    const sessions = await window.openbook.session.list();
    set({ sessions });
  },

  setCurrentSession: (session: Session | null) => {
    set({ currentSession: session });
    if (session) {
      get().loadMessages(session.id);
    }
  },

  // Messages
  messages: [],

  loadMessages: async (sessionId: string) => {
    const messages = await window.openbook.session.messages(sessionId);
    set({ messages });
  },

  // Chat
  isStreaming: false,
  streamingContent: "",

  sendMessage: async (text: string, selectedText?: string) => {
    const { currentSession } = get();
    if (!currentSession) return;

    set({ isStreaming: true, streamingContent: "" });

    // Add user message to local state immediately
    const userMsg: Message = {
      id: `temp_${Date.now()}`,
      sessionId: currentSession.id,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
      contextPackId: null,
      usageJson: null,
    };
    set((state) => ({ messages: [...state.messages, userMsg] }));

    // Set up stream event listener
    const unsubscribe = window.openbook.chat.onStreamEvent((event: unknown) => {
      const e = event as { type: string; delta?: string; result?: unknown };

      if (e.type === "text_delta" && e.delta) {
        set((state) => ({
          streamingContent: state.streamingContent + e.delta!,
        }));
      }

      if (e.type === "done") {
        const result = e.result as { content: string; usage: unknown };
        const assistantMsg: Message = {
          id: `temp_${Date.now()}_assistant`,
          sessionId: currentSession.id,
          role: "assistant",
          content: result.content || get().streamingContent,
          createdAt: new Date().toISOString(),
          contextPackId: null,
          usageJson: JSON.stringify(result.usage),
        };

        set((state) => ({
          messages: [...state.messages, assistantMsg],
          isStreaming: false,
          streamingContent: "",
        }));
        unsubscribe();
      }
    });

    // Start streaming
    await window.openbook.chat.stream({
      sessionId: currentSession.id,
      text,
      selectedText,
    });
  },

  // UI
  currentView: "library",
  setView: (view) => set({ currentView: view }),
  sidebarOpen: true,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));

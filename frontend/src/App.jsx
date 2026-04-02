import { useState, useEffect, useRef, useCallback } from "react";

const API = "http://localhost:8000";

// ── Helpers ──────────────────────────────────────────────────────────────────
const authHeaders = (token, json = false) => ({
  Authorization: `Bearer ${token}`,
  ...(json ? { "Content-Type": "application/json" } : {}),
});

// ── Tiny components ───────────────────────────────────────────────────────────
function Spinner({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ animation: "spin 0.8s linear infinite" }}>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="40 20" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

// ── Auth Screen ───────────────────────────────────────────────────────────────
function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const res = await fetch(`${API}/api/v1/user/auth/signup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Signup failed");
        setMode("login");
        setError("Account created! Please log in.");
      } else {
        const form = new URLSearchParams();
        form.append("username", email);
        form.append("password", password);
        const res = await fetch(`${API}/api/v1/user/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: form,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Login failed");
        onLogin(data.access_token);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.authWrap}>
      <div style={styles.authCard}>
        <div style={styles.authLogo}>
          <span style={styles.authLogoIcon}>⬡</span>
          <span style={styles.authLogoText}>DocMind</span>
        </div>
        <p style={styles.authSubtitle}>
          {mode === "login" ? "Sign in to your workspace" : "Create your account"}
        </p>

        <form onSubmit={handleSubmit} style={styles.authForm}>
          <label style={styles.label}>Email</label>
          <input
            style={styles.input}
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <label style={styles.label}>Password</label>
          <input
            style={styles.input}
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />

          {error && (
            <p style={{ ...styles.errorMsg, color: error.includes("created") ? "#4ade80" : "#f87171" }}>
              {error}
            </p>
          )}

          <button style={styles.authBtn} disabled={loading}>
            {loading ? <Spinner size={16} /> : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <p style={styles.authSwitch}>
          {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
          <button style={styles.authSwitchBtn} onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }}>
            {mode === "login" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null); // { session_id, title, pdf_name, messages[] }
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  // ── Fetch sessions ────────────────────────────────────────────────────────
  const fetchSessions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API}/api/chat/sessions`, { headers: authHeaders(token) });
      if (!res.ok) { if (res.status === 401) handleLogout(); return; }
      setSessions(await res.json());
    } catch {}
  }, [token]);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  // ── Scroll to bottom ──────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages]);

  // ── Load a session ────────────────────────────────────────────────────────
  async function loadSession(session_id) {
    try {
      const res = await fetch(`${API}/api/chat/${session_id}/messages`, { headers: authHeaders(token) });
      if (!res.ok) return;
      const data = await res.json();
      setActiveSession(data);
    } catch {}
  }

  // ── Upload PDF ────────────────────────────────────────────────────────────
  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".pdf")) { setUploadError("Only PDF files allowed."); return; }
    setUploadError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API}/api/upload`, { method: "POST", headers: authHeaders(token), body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      await fetchSessions();
      await loadSession(data.session_id);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  // ── Send message ──────────────────────────────────────────────────────────
  async function handleSend() {
    if (!prompt.trim() || !activeSession || sending) return;
    const userMsg = prompt.trim();
    setPrompt("");

    // Optimistic UI
    setActiveSession(prev => ({
      ...prev,
      messages: [...prev.messages, { role: "user", content: userMsg, created_at: new Date().toISOString() }],
    }));
    setSending(true);

    try {
      const res = await fetch(`${API}/api/chat`, {
        method: "POST",
        headers: authHeaders(token, true),
        body: JSON.stringify({ prompt: userMsg, session_id: activeSession.session_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error");
      setActiveSession(prev => ({
        ...prev,
        messages: [...prev.messages, { role: "assistant", content: data.response, created_at: new Date().toISOString() }],
      }));
    } catch (err) {
      setActiveSession(prev => ({
        ...prev,
        messages: [...prev.messages, { role: "assistant", content: `⚠️ ${err.message}`, created_at: new Date().toISOString() }],
      }));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    setToken("");
    setSessions([]);
    setActiveSession(null);
  }

  function handleLogin(t) {
    localStorage.setItem("token", t);
    setToken(t);
  }

  if (!token) return <AuthScreen onLogin={handleLogin} />;

  return (
    <div style={styles.shell}>
      <style>{cssAnimations}</style>

      {/* ── Sidebar ── */}
      <aside style={{ ...styles.sidebar, width: sidebarOpen ? 260 : 0, minWidth: sidebarOpen ? 260 : 0 }}>
        <div style={styles.sidebarInner}>
          {/* Logo */}
          <div style={styles.sidebarLogo}>
            <span style={styles.authLogoIcon}>⬡</span>
            <span style={{ ...styles.authLogoText, fontSize: 16 }}>DocMind</span>
          </div>

          {/* New Chat Button */}
          <button style={styles.newChatBtn} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Spinner size={14} /> : <PlusIcon />}
            <span>{uploading ? "Processing…" : "Upload PDF"}</span>
          </button>
          <input ref={fileInputRef} type="file" accept=".pdf" style={{ display: "none" }} onChange={handleUpload} />
          {uploadError && <p style={styles.uploadError}>{uploadError}</p>}

          {/* Sessions */}
          <div style={styles.sessionsList}>
            <p style={styles.sessionsLabel}>Recent Chats</p>
            {sessions.length === 0 && (
              <p style={styles.noSessions}>Upload a PDF to start chatting</p>
            )}
            {sessions.map(s => (
              <button
                key={s.session_id}
                style={{
                  ...styles.sessionItem,
                  ...(activeSession?.session_id === s.session_id ? styles.sessionItemActive : {}),
                }}
                onClick={() => loadSession(s.session_id)}
              >
                <span style={styles.sessionItemIcon}><FileIcon /></span>
                <span style={styles.sessionItemText}>{s.title?.replace(".pdf", "") || "Untitled"}</span>
              </button>
            ))}
          </div>

          {/* Logout */}
          <button style={styles.logoutBtn} onClick={handleLogout}>
            <LogoutIcon /> Sign out
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={styles.main}>
        {/* Topbar */}
        <header style={styles.topbar}>
          <button style={styles.toggleBtn} onClick={() => setSidebarOpen(o => !o)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div style={styles.topbarTitle}>
            {activeSession ? (
              <>
                <span style={styles.topbarPdfIcon}><FileIcon /></span>
                <span>{activeSession.pdf_name || activeSession.title}</span>
              </>
            ) : (
              <span style={{ color: "var(--muted)" }}>Select or upload a PDF to begin</span>
            )}
          </div>
        </header>

        {/* Messages */}
        <div style={styles.messages}>
          {!activeSession && (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>⬡</div>
              <h2 style={styles.emptyTitle}>Ask anything about your PDF</h2>
              <p style={styles.emptySubtitle}>Upload a document from the sidebar to start a conversation</p>
              <button style={styles.emptyUploadBtn} onClick={() => fileInputRef.current?.click()}>
                <PlusIcon /> Upload PDF
              </button>
            </div>
          )}

          {activeSession?.messages?.map((msg, i) => (
            <div key={i} style={{ ...styles.msgRow, justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}>
              {msg.role === "assistant" && <div style={styles.avatarBot}>⬡</div>}
              <div style={{
                ...styles.bubble,
                ...(msg.role === "user" ? styles.bubbleUser : styles.bubbleBot),
              }}>
                {msg.content}
              </div>
              {msg.role === "user" && <div style={styles.avatarUser}>U</div>}
            </div>
          ))}

          {sending && (
            <div style={{ ...styles.msgRow, justifyContent: "flex-start" }}>
              <div style={styles.avatarBot}>⬡</div>
              <div style={{ ...styles.bubble, ...styles.bubbleBot, ...styles.typingBubble }}>
                <span style={styles.dot} /><span style={{ ...styles.dot, animationDelay: "0.2s" }} /><span style={{ ...styles.dot, animationDelay: "0.4s" }} />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={styles.inputArea}>
          <div style={styles.inputWrap}>
            <textarea
              ref={textareaRef}
              style={styles.textarea}
              rows={1}
              placeholder={activeSession ? "Ask about your document…" : "Upload a PDF first…"}
              value={prompt}
              disabled={!activeSession || sending}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              style={{ ...styles.sendBtn, opacity: (!prompt.trim() || !activeSession || sending) ? 0.4 : 1 }}
              onClick={handleSend}
              disabled={!prompt.trim() || !activeSession || sending}
            >
              {sending ? <Spinner size={16} /> : <SendIcon />}
            </button>
          </div>
          <p style={styles.inputHint}>Press Enter to send · Shift+Enter for new line</p>
        </div>
      </main>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = {
  shell: {
    display: "flex",
    height: "100vh",
    background: "#0d0d0f",
    color: "#e8e6e1",
    fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
    overflow: "hidden",
  },

  // Auth
  authWrap: {
    minHeight: "100vh",
    background: "linear-gradient(135deg, #0d0d0f 0%, #12121a 100%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
  },
  authCard: {
    background: "#16161e",
    border: "1px solid #2a2a35",
    borderRadius: 16,
    padding: "40px 36px",
    width: "100%",
    maxWidth: 400,
    boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
  },
  authLogo: { display: "flex", alignItems: "center", gap: 10, marginBottom: 6 },
  authLogoIcon: { fontSize: 26, color: "#7c6af7" },
  authLogoText: { fontSize: 22, fontWeight: 700, letterSpacing: "-0.5px", color: "#e8e6e1" },
  authSubtitle: { color: "#6b6b7a", fontSize: 14, marginBottom: 28, marginTop: 4 },
  authForm: { display: "flex", flexDirection: "column", gap: 8 },
  label: { fontSize: 13, fontWeight: 500, color: "#9a9aaa", marginBottom: 2 },
  input: {
    background: "#1e1e2a",
    border: "1px solid #2a2a38",
    borderRadius: 8,
    padding: "10px 14px",
    color: "#e8e6e1",
    fontSize: 14,
    outline: "none",
    marginBottom: 8,
    transition: "border-color 0.2s",
  },
  errorMsg: { fontSize: 13, margin: "4px 0 8px" },
  authBtn: {
    background: "#7c6af7",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "11px 0",
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
    transition: "background 0.2s",
  },
  authSwitch: { textAlign: "center", fontSize: 13, color: "#6b6b7a", marginTop: 20 },
  authSwitchBtn: { background: "none", border: "none", color: "#7c6af7", cursor: "pointer", fontWeight: 600, fontSize: 13 },

  // Sidebar
  sidebar: {
    background: "#111118",
    borderRight: "1px solid #1e1e28",
    overflow: "hidden",
    transition: "width 0.25s ease, min-width 0.25s ease",
    flexShrink: 0,
  },
  sidebarInner: {
    width: 260,
    height: "100%",
    display: "flex",
    flexDirection: "column",
    padding: "20px 14px",
    boxSizing: "border-box",
  },
  sidebarLogo: { display: "flex", alignItems: "center", gap: 8, marginBottom: 20, padding: "0 6px" },
  newChatBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "#7c6af7",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "9px 14px",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    marginBottom: 20,
    transition: "background 0.2s",
  },
  uploadError: { fontSize: 12, color: "#f87171", marginTop: -14, marginBottom: 8, paddingLeft: 4 },
  sessionsList: { flex: 1, overflowY: "auto" },
  sessionsLabel: { fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", color: "#44444f", textTransform: "uppercase", margin: "0 6px 8px" },
  noSessions: { fontSize: 13, color: "#44444f", padding: "8px 6px" },
  sessionItem: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    background: "transparent",
    border: "none",
    borderRadius: 8,
    padding: "8px 10px",
    cursor: "pointer",
    color: "#9a9aaa",
    fontSize: 13,
    textAlign: "left",
    transition: "background 0.15s, color 0.15s",
    marginBottom: 2,
  },
  sessionItemActive: { background: "#1e1e2e", color: "#e8e6e1" },
  sessionItemIcon: { flexShrink: 0, opacity: 0.6 },
  sessionItemText: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  logoutBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "transparent",
    border: "none",
    color: "#44444f",
    fontSize: 13,
    cursor: "pointer",
    padding: "8px 6px",
    borderRadius: 8,
    transition: "color 0.15s",
    marginTop: 8,
  },

  // Main
  main: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  topbar: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "14px 20px",
    borderBottom: "1px solid #1e1e28",
    background: "#0d0d0f",
    flexShrink: 0,
  },
  toggleBtn: {
    background: "transparent",
    border: "none",
    color: "#6b6b7a",
    cursor: "pointer",
    display: "flex",
    padding: 4,
    borderRadius: 6,
  },
  topbarTitle: { display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 500, color: "#c8c6c1" },
  topbarPdfIcon: { color: "#7c6af7" },

  // Messages
  messages: {
    flex: 1,
    overflowY: "auto",
    padding: "24px 20px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  emptyState: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 40,
    margin: "auto",
  },
  emptyIcon: { fontSize: 52, color: "#2a2a3a", marginBottom: 16 },
  emptyTitle: { fontSize: 22, fontWeight: 700, color: "#c8c6c1", marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: "#6b6b7a", maxWidth: 320, lineHeight: 1.6 },
  emptyUploadBtn: {
    marginTop: 24,
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "#1e1e2e",
    border: "1px solid #2a2a3a",
    borderRadius: 10,
    padding: "10px 20px",
    color: "#c8c6c1",
    fontSize: 14,
    cursor: "pointer",
    fontWeight: 500,
  },
  msgRow: { display: "flex", alignItems: "flex-end", gap: 10 },
  avatarBot: {
    width: 30, height: 30, borderRadius: "50%",
    background: "#1e1e2e", border: "1px solid #2a2a3a",
    display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 14, color: "#7c6af7", flexShrink: 0,
  },
  avatarUser: {
    width: 30, height: 30, borderRadius: "50%",
    background: "#7c6af7",
    display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 12, fontWeight: 700, color: "#fff", flexShrink: 0,
  },
  bubble: {
    maxWidth: "68%",
    padding: "12px 16px",
    borderRadius: 14,
    fontSize: 14,
    lineHeight: 1.65,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
  bubbleUser: { background: "#7c6af7", color: "#fff", borderBottomRightRadius: 4 },
  bubbleBot: { background: "#16161e", border: "1px solid #2a2a35", color: "#d8d6d1", borderBottomLeftRadius: 4 },
  typingBubble: { display: "flex", alignItems: "center", gap: 5, padding: "14px 18px" },
  dot: {
    width: 7, height: 7, borderRadius: "50%", background: "#6b6b7a",
    display: "inline-block", animation: "bounce 1s infinite",
  },

  // Input
  inputArea: {
    padding: "14px 20px 16px",
    borderTop: "1px solid #1e1e28",
    background: "#0d0d0f",
    flexShrink: 0,
  },
  inputWrap: {
    display: "flex",
    alignItems: "flex-end",
    gap: 10,
    background: "#16161e",
    border: "1px solid #2a2a35",
    borderRadius: 12,
    padding: "8px 8px 8px 16px",
  },
  textarea: {
    flex: 1,
    background: "transparent",
    border: "none",
    outline: "none",
    color: "#e8e6e1",
    fontSize: 14,
    lineHeight: 1.6,
    resize: "none",
    maxHeight: 120,
    overflowY: "auto",
    fontFamily: "inherit",
    padding: "4px 0",
  },
  sendBtn: {
    background: "#7c6af7",
    border: "none",
    borderRadius: 8,
    width: 36, height: 36,
    display: "flex", alignItems: "center", justifyContent: "center",
    cursor: "pointer",
    color: "#fff",
    flexShrink: 0,
    transition: "opacity 0.2s",
  },
  inputHint: { fontSize: 11, color: "#333340", textAlign: "center", marginTop: 8, marginBottom: 0 },
};

const cssAnimations = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0d0d0f; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes bounce {
    0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
    40% { transform: translateY(-6px); opacity: 1; }
  }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #2a2a3a; border-radius: 4px; }
  textarea::placeholder { color: #44444f; }
  input::placeholder { color: #44444f; }
  input:focus { border-color: #7c6af7 !important; }
`;

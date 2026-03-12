import React, { useState, useCallback, useEffect } from "react";
import IssueList from "./components/IssueList";
import IssueForm from "./components/IssueForm";
import RuleEditor from "./components/RuleEditor";
import { Toast } from "./components/UI";

const APP_VIEW_STATE_KEY = "issue_app_view_state_v1";

function loadAppViewState() {
  try {
    const raw = window.sessionStorage.getItem(APP_VIEW_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const screen = ["list", "form", "rules"].includes(parsed?.screen)
      ? parsed.screen
      : "list";
    const selectedIssue =
      parsed && typeof parsed.selectedIssue === "object"
        ? parsed.selectedIssue
        : null;
    return { screen, selectedIssue };
  } catch {
    return null;
  }
}

export default function App() {
  const persisted = loadAppViewState();
  const [screen, setScreen] = useState(persisted?.screen || "list");
  const [selectedIssue, setSelectedIssue] = useState(
    persisted?.selectedIssue || null
  );
  const [toast, setToast] = useState({ message: "", type: "success" });

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast({ message: "", type: "success" }), 4000);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        APP_VIEW_STATE_KEY,
        JSON.stringify({ screen, selectedIssue })
      );
    } catch {
      // non-blocking
    }
  }, [screen, selectedIssue]);

  useEffect(() => {
    if (screen === "rules" && !selectedIssue?.["Issue ID"]) {
      setScreen("list");
    }
  }, [screen, selectedIssue]);

  return (
    <>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes slideIn { from { transform: translateX(100px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: "", type: "success" })}
      />
      <div style={{ maxWidth: 1440, margin: "0 auto", padding: "28px 32px" }}>
        {screen === "list" && (
          <IssueList
            showToast={showToast}
            onCreateIssue={() => {
              setSelectedIssue(null);
              setScreen("form");
            }}
            onEditIssue={(issue) => {
              setSelectedIssue(issue);
              setScreen("form");
            }}
            onEditRules={(issue) => {
              setSelectedIssue(issue);
              setScreen("rules");
            }}
          />
        )}
        {screen === "form" && (
          <IssueForm
            issue={selectedIssue}
            onBack={() => setScreen("list")}
            onSaved={() => {
              showToast(
                selectedIssue ? "Issue updated" : "Issue created",
                "success"
              );
              setScreen("list");
            }}
            showToast={showToast}
          />
        )}
        {screen === "rules" && (
          <RuleEditor
            issue={selectedIssue}
            onBack={() => setScreen("list")}
            showToast={showToast}
          />
        )}
      </div>
    </>
  );
}

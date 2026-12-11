import { useEffect, useState } from "react";
import { apiRequest } from "../api";

function operationLabel(operation) {
  return String(operation || "other").replaceAll("_", " ").toUpperCase();
}

export default function ExplainPanel({ step, enabled, onToggle, codeLine = "", token }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");

  useEffect(() => {
    setAnswer(null);
    setAskError("");
    setQuestion("");
  }, [step?.index, step?.line]);

  async function handleAsk(event) {
    event.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion || asking) return;

    setAsking(true);
    setAskError("");
    setAnswer(null);
    try {
      const result = await apiRequest("/ask/", {
        method: "POST",
        token,
        body: {
          question: cleanQuestion,
          step,
          code_line: codeLine,
        },
      });
      setAnswer({
        text: result?.answer || "The server did not return an answer.",
        source: result?.source === "ai" ? "AI" : "Rules",
      });
    } catch (error) {
      setAskError(error?.data?.detail || error?.message || "Could not get an answer. Please try again.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <section className="visualizer-panel explain-panel">
      <div className="visualizer-panel-heading explain-heading">
        <div><span className="panel-kicker">STEP-BY-STEP GUIDE</span><h2>Explanation</h2></div>
        <label className="explain-toggle">
          <input type="checkbox" checked={enabled} onChange={onToggle} />
          <span className="toggle-track" /><span>Explain mode</span>
        </label>
      </div>

      {enabled ? (
        <div className="explanation-content">
          <span className={`operation-badge operation-${String(step?.operation || "other").toLowerCase()}`}>
            {operationLabel(step?.operation)}
          </span>
          <p>{step?.explanation || "No explanation was provided for this step."}</p>
          {step?.line ? <span className="explanation-line">This step corresponds to line {step.line}.</span> : null}

          <form className="ask-step-form" onSubmit={handleAsk}>
            <label htmlFor="ask-about-step">Ask about this step</label>
            <div className="ask-step-controls">
              <input
                id="ask-about-step"
                type="text"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Why did this item move?"
                maxLength={500}
                disabled={asking}
              />
              <button type="submit" disabled={!question.trim() || asking}>
                {asking ? "Asking…" : "Ask"}
              </button>
            </div>
          </form>

          {asking && <p className="ask-status" role="status">Preparing an explanation for this step…</p>}
          {askError && <p className="ask-error" role="alert">{askError}</p>}
          {answer && (
            <div className="ask-answer" aria-live="polite">
              <div className="ask-answer-heading"><strong>Answer</strong><span>{answer.source}</span></div>
              <p>{answer.text}</p>
            </div>
          )}
        </div>
      ) : (
        <p className="panel-empty">Explanation is hidden. Turn Explain mode on to show it.</p>
      )}
    </section>
  );
}

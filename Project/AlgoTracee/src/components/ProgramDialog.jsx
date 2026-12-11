
import { useEffect, useState } from "react";

export default function ProgramDialog({
  mode,
  program,
  onClose,
  onSave,
  saving,
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setTitle(program?.title || "");
    setNotes(program?.notes || "");
    setCode(program?.code || "");
    setError("");
  }, [program]);

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!title.trim()) {
      setError("Please enter a program title.");
      return;
    }

    if (!code.trim()) {
      setError("Please enter some Python code.");
      return;
    }

    onSave({
      title: title.trim(),
      notes: notes.trim(),
      code,
    }).catch((saveError) => {
      setError(saveError.message || "Unable to save the program.");
    });
  }

  const isEditing = mode === "edit";

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <section
        className="program-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="program-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-heading">
          <div>
            <span className="dashboard-eyebrow">
              PROGRAM MANAGEMENT
            </span>

            <h2 id="program-dialog-title">
              {isEditing ? "Edit program" : "Create a program"}
            </h2>

            <p>
              {isEditing
                ? "Update your saved program details and code."
                : "Save a Python program to your AlgoTrace workspace."}
            </p>
          </div>

          <button
            type="button"
            className="dialog-close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="program-form">
          <div className="form-group">
            <label htmlFor="program-title">Program title</label>
            <input
              id="program-title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="For example: Array insertion"
              maxLength={150}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="program-notes">Notes</label>
            <textarea
              id="program-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="What does this program demonstrate?"
              rows={2}
            />
          </div>

          <div className="form-group">
            <label htmlFor="program-code">Python code</label>
            <textarea
              id="program-code"
              className="program-code-input"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Write or paste your Python code here..."
              rows={12}
              spellCheck="false"
              required
            />
            <span className="field-hint">
              The full code editor and syntax highlighting will be added in Phase 5.
            </span>
          </div>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="dialog-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="dashboard-primary-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : isEditing
                  ? "Save changes"
                  : "Create program"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

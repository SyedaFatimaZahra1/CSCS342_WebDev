import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

import Navbar from "../components/Navbar";
import ProgramDialog from "../components/ProgramDialog";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.programs)) return data.programs;
  if (Array.isArray(data?.samples)) return data.samples;

  return [];
}

function getErrorMessage(error) {
  const data = error.data;

  if (data?.detail) return data.detail;

  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([field, messages]) => {
        const message = Array.isArray(messages)
          ? messages.join(" ")
          : String(messages);

        return `${field}: ${message}`;
      })
      .join(" ");
  }

  return error.message || "Something went wrong.";
}

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStructureName(value) {
  if (!value) return "General Python";

  const names = {
    array: "Array",
    stack: "Stack",
    queue: "Queue",
    linked_list: "Linked List",
    linkedlist: "Linked List",
  };

  const normalized = String(value).toLowerCase();

  return names[normalized] ||
    normalized.replaceAll("_", " ").replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

export default function Dashboard() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [programs, setPrograms] = useState([]);
  const [samples, setSamples] = useState([]);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [dialogMode, setDialogMode] = useState(null);
  const [activeProgram, setActiveProgram] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [selectedDetails, setSelectedDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [showSamples, setShowSamples] = useState(false);
  const [search, setSearch] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const [programData, sampleData] = await Promise.all([
        apiRequest("/programs/", { token }),
        apiRequest("/samples/"),
      ]);

      setPrograms(getList(programData));
      setSamples(getList(sampleData));
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredPrograms = programs.filter((program) => {
    const searchText = search.toLowerCase();

    return (
      program.title?.toLowerCase().includes(searchText) ||
      program.notes?.toLowerCase().includes(searchText) ||
      program.structure?.toLowerCase().includes(searchText)
    );
  });

  function openCreateDialog(sample = null) {
    setActiveProgram(
      sample
        ? {
            title: sample.title,
            notes: sample.description || "",
            code: sample.code || "",
          }
        : {
            title: "",
            notes: "",
            code: "",
          }
    );

    setDialogMode("create");
  }

  function openEditDialog(program) {
    setActiveProgram(program);
    setSelectedDetails(null);
    setDialogMode("edit");
  }

  function closeDialog() {
    if (saving) return;

    setDialogMode(null);
    setActiveProgram(null);
  }

  async function handleSaveProgram(values) {
    setSaving(true);

    try {
      if (dialogMode === "edit") {
        const updated = await apiRequest(
          `/programs/${activeProgram.id}/`,
          {
            method: "PATCH",
            token,
            body: values,
          }
        );

        setPrograms((current) =>
          current.map((item) =>
            item.id === activeProgram.id ? updated : item
          )
        );

        setNotice("Your program has been updated.");
      } else {
        const created = await apiRequest("/programs/", {
          method: "POST",
          token,
          body: values,
        });

        setPrograms((current) => [created, ...current]);
        setNotice("Your program has been created.");
      }

      setDialogMode(null);
      setActiveProgram(null);
    } catch (error) {
      throw new Error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function openProgram(program) {
    setDetailsLoading(true);
    setSelectedDetails(null);

    try {
      const details = await apiRequest(
        `/programs/${program.id}/`,
        { token }
      );

      setSelectedDetails(details);
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setDetailsLoading(false);
    }
  }

  async function deleteProgram(program) {
    const confirmed = window.confirm(
      `Delete "${program.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setPageError("");
    setNotice("");

    try {
      await apiRequest(`/programs/${program.id}/`, {
        method: "DELETE",
        token,
      });

      setPrograms((current) =>
        current.filter((item) => item.id !== program.id)
      );

      if (selectedDetails?.id === program.id) {
        setSelectedDetails(null);
      }

      setNotice("The program has been deleted.");
    } catch (error) {
      setPageError(getErrorMessage(error));
    }
  }

  async function handleFileUpload(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setPageError("");
    setNotice("");

    if (!file.name.toLowerCase().endsWith(".py")) {
      setPageError("Please select a Python file ending in .py.");
      event.target.value = "";
      return;
    }

    if (file.size > 20 * 1024) {
      setPageError("The file must not exceed 20 KB.");
      event.target.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);

    try {
      const uploaded = await apiRequest("/programs/", {
        method: "POST",
        token,
        body: formData,
      });

      setPrograms((current) => [uploaded, ...current]);
      setNotice("Your Python file has been uploaded.");
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  function startNewProgram() {
    openCreateDialog();
  }

  return (
    <>
      <Navbar />

      <main className="dashboard-page">
        <section className="dashboard-welcome">
          <div>
            <span className="dashboard-eyebrow">
              YOUR WORKSPACE
            </span>

            <h1>
              Welcome back, <span>{user?.username || "Student"}</span>
            </h1>

            <p>
              Manage your Python programs and continue learning
              data structures step by step.
            </p>
          </div>

          <button
            className="dashboard-primary-button"
            onClick={startNewProgram}
          >
            Create new program
          </button>
        </section>

        {pageError && (
          <div className="dashboard-alert error" role="alert">
            {pageError}
          </div>
        )}

        {notice && (
          <div className="dashboard-alert success" role="status">
            {notice}
          </div>
        )}

        <section className="dashboard-stats">
          <div className="stat-card">
            <span className="stat-label">Saved programs</span>
            <strong>{loading ? "—" : programs.length}</strong>
            <span className="stat-description">
              Programs in your workspace
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Sample library</span>
            <strong>{loading ? "—" : samples.length}</strong>
            <span className="stat-description">
              Backend learning examples
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Account</span>
            <strong className="account-stat">
              {user?.username || "Student"}
            </strong>
            <span className="stat-description">
              Signed in successfully
            </span>
          </div>
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <div>
              <span className="dashboard-eyebrow">
                YOUR WORK
              </span>
              <h2>Saved programs</h2>
              <p>
                Open, update or remove your saved Python programs.
              </p>
            </div>

            <button
              className="secondary-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading..." : "Upload Python file"}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".py"
              hidden
              onChange={handleFileUpload}
            />
          </div>

          <div className="program-toolbar">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search your programs..."
              aria-label="Search saved programs"
            />

            <span>
              {filteredPrograms.length}{" "}
              {filteredPrograms.length === 1 ? "program" : "programs"}
            </span>
          </div>

          {loading ? (
            <div className="dashboard-empty">
              <div className="loading-spinner"></div>
              <p>Loading your workspace...</p>
            </div>
          ) : filteredPrograms.length === 0 ? (
            <div className="dashboard-empty">
              <h3>
                {search ? "No matching programs" : "No saved programs yet"}
              </h3>

              <p>
                {search
                  ? "Try another search term."
                  : "Create your first Python program or upload an existing .py file."}
              </p>

              {!search && (
                <div className="empty-actions">
                  <button
                    className="dashboard-primary-button"
                    onClick={startNewProgram}
                  >
                    Create new program
                  </button>

                  <button
                    className="secondary-button"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Upload a file
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="program-grid">
              {filteredPrograms.map((program) => (
                <article className="program-card" key={program.id}>
                  <div className="program-card-top">
                    <span className="program-type">
                      {getStructureName(program.structure)}
                    </span>

                    <span className="program-date">
                      Updated {formatDate(program.updated_at)}
                    </span>
                  </div>

                  <h3>{program.title}</h3>

                  <p className="program-notes">
                    {program.notes || "No notes added for this program."}
                  </p>

                  <div className="program-card-actions">
                    <button
                      className="program-open-button"
                      onClick={() => openProgram(program)}
                    >
                      Open details
                    </button>
                    <button
                      className="program-visualize-button"
                      onClick={() => navigate(`/visualize/${program.id}`)}
                    >
                      Visualize
                    </button>

                    <button
                      className="program-icon-button"
                      onClick={() => openEditDialog(program)}
                      aria-label={`Edit ${program.title}`}
                      title="Edit program"
                    >
                      Edit
                    </button>

                    <button
                      className="program-icon-button delete-action"
                      onClick={() => deleteProgram(program)}
                      aria-label={`Delete ${program.title}`}
                      title="Delete program"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="dashboard-section sample-section">
          <div className="section-heading">
            <div>
              <span className="dashboard-eyebrow">
                LEARNING RESOURCES
              </span>
              <h2>Sample programs</h2>
              <p>
                Explore the examples supplied by the AlgoTrace backend.
              </p>
            </div>

            <button
              className="secondary-button"
              onClick={() => setShowSamples((current) => !current)}
            >
              {showSamples ? "Hide samples" : "Browse samples"}
            </button>
          </div>

          {showSamples && (
            samples.length === 0 ? (
              <div className="dashboard-empty">
                <p>No samples were returned by the backend.</p>
              </div>
            ) : (
              <div className="sample-grid">
                {samples.map((sample) => (
                  <article className="sample-card" key={sample.id}>
                    <span className="program-type">
                      {getStructureName(sample.structure)}
                    </span>

                    <h3>{sample.title}</h3>

                    <p>
                      {sample.description || "No description provided."}
                    </p>

                    <div className="sample-card-actions">
                      <button
                        className="program-open-button"
                        onClick={() => openCreateDialog(sample)}
                      >
                        Save to my programs
                      </button>
                      <button
                        className="program-visualize-button"
                        onClick={() => navigate(`/visualize/sample/${sample.id}`)}
                      >
                        Try sample
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}
        </section>
      </main>

      {dialogMode && (
        <ProgramDialog
          mode={dialogMode}
          program={activeProgram}
          onClose={closeDialog}
          onSave={handleSaveProgram}
          saving={saving}
        />
      )}

      {(detailsLoading || selectedDetails) && (
        <div
          className="dialog-backdrop"
          onMouseDown={() => {
            if (!detailsLoading) setSelectedDetails(null);
          }}
        >
          <section
            className="program-dialog details-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="details-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            {detailsLoading ? (
              <div className="dashboard-empty">
                <div className="loading-spinner"></div>
                <p>Loading program details...</p>
              </div>
            ) : (
              <>
                <div className="dialog-heading">
                  <div>
                    <span className="dashboard-eyebrow">
                      SAVED PROGRAM
                    </span>
                    <h2 id="details-title">{selectedDetails.title}</h2>
                    <p>
                      {selectedDetails.notes || "No notes added."}
                    </p>
                  </div>

                  <button
                    className="dialog-close"
                    onClick={() => setSelectedDetails(null)}
                    aria-label="Close details"
                  >
                    ×
                  </button>
                </div>

                <div className="details-meta">
                  <span>
                    Structure: {getStructureName(selectedDetails.structure)}
                  </span>
                  <span>
                    Updated: {formatDate(selectedDetails.updated_at)}
                  </span>
                </div>

                <div className="details-code">
                  <div className="details-code-heading">
                    <span>Python source code</span>
                  </div>
                  <pre>
                    <code>{selectedDetails.code || "No code available."}</code>
                  </pre>
                </div>

                <div className="dialog-actions">
                  <button
                    className="program-visualize-button"
                    onClick={() => {
                      const programId = selectedDetails.id;
                      setSelectedDetails(null);
                      navigate(`/visualize/${programId}`);
                    }}
                  >
                    Visualize program
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => openEditDialog(selectedDetails)}
                  >
                    Edit program
                  </button>

                  <button
                    className="secondary-button"
                    onClick={() => setSelectedDetails(null)}
                  >
                    Close details
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import Navbar from "../components/Navbar";
import CodePanel from "../components/CodePanel";
import VariablesPanel from "../components/VariablesPanel";
import ExplainPanel from "../components/ExplainPanel";
import OpsChart from "../components/OpsChart";
import Controls from "../components/Controls";
import ArrayView from "../components/renderers/ArrayView";
import StackView from "../components/renderers/StackView";
import QueueView from "../components/renderers/QueueView";
import LinkedListView from "../components/renderers/LinkedListView";
import "../visualizer.css";

function messageFrom(error) {
  return error?.data?.detail || error?.message || "Something went wrong while loading this program.";
}

export default function Visualizer() {
  const { id, sampleId } = useParams();
  const { token } = useAuth();
  const isSample = Boolean(sampleId);
  const [program, setProgram] = useState(null);
  const [trace, setTrace] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [explainMode, setExplainMode] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("normal");
  const codePanelRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setPageError("");
      setProgram(null);
      setTrace(null);
      setCurrentStep(0);
      setPlaying(false);
      try {
        let details;
        let result;
        if (isSample) {
          const samples = await apiRequest("/samples/");
          details = samples.find((item) => String(item.id) === String(sampleId));
          if (!details) throw new Error(`Sample "${sampleId}" was not found.`);
          if (!details.code) throw new Error("This sample does not contain Python source code.");
          result = await apiRequest("/trace/", { method: "POST", body: { code: details.code } });
        } else {
          details = await apiRequest(`/programs/${id}/`, { token });
          result = await apiRequest(`/programs/${id}/trace/`, { method: "POST", token });
        }
        if (cancelled) return;
        setProgram(details);
        if (!result?.ok) {
          const traceError = result?.error || {};
          setTrace(result);
          setPageError(`${traceError.message || result?.message || "The program could not be traced."}${traceError.line || result?.line ? ` (Line ${traceError.line || result.line})` : ""}`);
        } else {
          setTrace(result);
        }
      } catch (error) {
        if (!cancelled) setPageError(messageFrom(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id, sampleId, isSample, token]);

  const steps = trace?.steps || [];
  const activeStep = steps[currentStep] || null;
  const previousStep = currentStep > 0 ? steps[currentStep - 1] : null;
  const totalSteps = steps.length;

  const goToStep = useCallback((next) => {
    setCurrentStep(Math.max(0, Math.min(totalSteps - 1, Number(next) || 0)));
  }, [totalSteps]);

  useEffect(() => {
    if (!playing || totalSteps < 2) return undefined;
    const delays = { slow: 1400, normal: 800, fast: 350 };
    const timer = window.setInterval(() => {
      setCurrentStep((step) => Math.min(step + 1, totalSteps - 1));
    }, delays[speed]);
    return () => window.clearInterval(timer);
  }, [playing, speed, totalSteps]);

  useEffect(() => {
    if (playing && currentStep >= totalSteps - 1) setPlaying(false);
  }, [currentStep, playing, totalSteps]);

  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (typing || pageError || loading || !totalSteps) return;
      if (event.code === "ArrowLeft") { event.preventDefault(); setPlaying(false); goToStep(currentStep - 1); }
      if (event.code === "ArrowRight") { event.preventDefault(); setPlaying(false); goToStep(currentStep + 1); }
      if (event.code === "Space") { event.preventDefault(); setPlaying((value) => !value); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentStep, goToStep, loading, pageError, totalSteps]);

  useEffect(() => {
    codePanelRef.current?.scrollToActiveLine?.(activeStep?.line);
  }, [activeStep?.line]);

  function reset() { setPlaying(false); setCurrentStep(0); }

  return (
    <>
      <Navbar />
      <main className="visualizer-page">
        <div className="visualizer-topbar">
          <div>
            <span className="visualizer-eyebrow">ALGORITHM VISUALIZER</span>
            <h1>{program?.title || (loading ? "Loading visualizer…" : "Visualizer")}</h1>
            <p>{program?.notes || "Follow the Python program one execution step at a time."}</p>
          </div>
          <Link className="visualizer-back-link" to="/dashboard">Back to dashboard</Link>
        </div>

        {loading && <div className="visualizer-state"><span className="visualizer-spinner" />Loading your program and execution trace…</div>}
        {!loading && pageError && (
          <section className="visualizer-error" role="alert">
            <h2>Unable to visualize this program</h2>
            <p>{pageError}</p>
            <p className="visualizer-error-hint">Check the Python code and try again. No playback controls are shown because a valid trace is not available.</p>
          </section>
        )}
        {!loading && !pageError && trace?.ok && totalSteps === 0 && (
          <section className="visualizer-empty"><h2>No execution steps were recorded</h2><p>This code completed without producing traceable line events.</p></section>
        )}

        {!loading && !pageError && trace?.ok && totalSteps > 0 && (
          <>
            {trace.truncated && <p className="visualizer-note">This trace reached the backend step limit. The displayed steps are the first part of the execution.</p>}
            <div className="visualizer-layout">
              <CodePanel ref={codePanelRef} code={program?.code || ""} currentLine={activeStep?.line} />
              <div className="visualizer-workspace">
                <section className="structure-board">
                  <div className="structure-board-heading"><div><span className="panel-kicker">LIVE VISUALIZATION</span><h2>Data structure state</h2></div><span className="structure-step-chip">{String(activeStep?.operation || "other").toUpperCase()}</span></div>
                  {Array.isArray(activeStep?.structures) && activeStep.structures.length ? activeStep.structures.map((structure, index) => {
                    const previousStructure = previousStep?.structures?.find((item) => item.name === structure.name && item.kind === structure.kind);
                    const props = { structure, previousStructure };
                    const kind = String(structure.kind || "array").toLowerCase();
                    let View = ArrayView;
                    if (kind === "stack") View = StackView;
                    else if (kind === "queue") View = QueueView;
                    else if (["linkedlist", "linked_list", "linked-list"].includes(kind)) View = LinkedListView;
                    return <article className="structure-instance" key={`${structure.name || "structure"}-${kind}-${index}`}><div className="structure-instance-title"><h3>{structure.name || `Structure ${index + 1}`}</h3><span>{kind.toUpperCase()}</span></div><View {...props} /></article>;
                  }) : <div className="structure-empty structure-empty-board">No data structure snapshot is available for this step.</div>}
                  <div className="structure-legend"><span className="legend-swatch" /> Accent = changed this step</div>
                </section>
                <details className="ops-chart-card">
                  <summary>
                    <span><span className="panel-kicker">TRACE SUMMARY</span><strong>How many operations?</strong></span>
                    <span className="ops-chart-chevron" aria-hidden="true">⌄</span>
                  </summary>
                  <OpsChart operations={trace.operations || {}} />
                </details>
                <div className="visualizer-step-heading">
                  <span>Execution progress</span>
                  <strong>Step {currentStep + 1} of {totalSteps}</strong>
                </div>
                <div className="visualizer-panels">
                  <VariablesPanel variables={activeStep?.variables || {}} />
                  <ExplainPanel step={activeStep} enabled={explainMode} onToggle={() => setExplainMode((value) => !value)} codeLine={(program?.code || "").split(/\r?\n/)[Math.max(0, (activeStep?.line || 1) - 1)] || ""} token={token} />
                </div>
              </div>
            </div>
            <Controls currentStep={currentStep} totalSteps={totalSteps} playing={playing} speed={speed} onReset={reset} onPrevious={() => { setPlaying(false); goToStep(currentStep - 1); }} onNext={() => { setPlaying(false); goToStep(currentStep + 1); }} onTogglePlay={() => setPlaying((value) => !value)} onSpeedChange={setSpeed} onStepChange={(value) => { setPlaying(false); goToStep(value); }} />
            <p className="visualizer-shortcuts">Keyboard: ← Previous · → Next · Space Play/Pause</p>
          </>
        )}
      </main>
    </>
  );
}

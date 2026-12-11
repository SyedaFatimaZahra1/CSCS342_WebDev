export default function Controls({ currentStep, totalSteps, playing, speed, onReset, onPrevious, onNext, onTogglePlay, onSpeedChange, onStepChange }) {
  const atStart = currentStep <= 0;
  const atEnd = currentStep >= totalSteps - 1;
  return (
    <section className="visualizer-controls" aria-label="Trace playback controls">
      <div className="control-buttons">
        <button type="button" className="control-secondary" onClick={onReset} disabled={atStart && !playing}>Reset</button>
        <button type="button" className="control-secondary" onClick={onPrevious} disabled={atStart}>Previous</button>
        <button type="button" className="control-primary" onClick={onTogglePlay} disabled={atEnd && !playing}>{playing ? "Pause" : "Play"}</button>
        <button type="button" className="control-secondary" onClick={onNext} disabled={atEnd}>Next</button>
      </div>
      <label className="speed-control">Speed<select value={speed} onChange={(event) => onSpeedChange(event.target.value)}><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>
      <label className="step-slider"><span>Step {currentStep + 1} / {totalSteps}</span><input type="range" min="0" max={Math.max(0, totalSteps - 1)} value={currentStep} onChange={(event) => onStepChange(Number(event.target.value))} aria-label="Jump to execution step" /></label>
    </section>
  );
}

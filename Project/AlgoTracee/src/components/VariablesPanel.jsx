export default function VariablesPanel({ variables }) {
  const entries = Object.entries(variables || {});
  return (
    <section className="visualizer-panel variables-panel">
      <div className="visualizer-panel-heading"><div><span className="panel-kicker">LIVE STATE</span><h2>Variables</h2></div><span className="panel-count">{entries.length}</span></div>
      {entries.length === 0 ? <p className="panel-empty">No variables were captured at this step.</p> : (
        <div className="variable-list">{entries.map(([name, value]) => <div className="variable-row" key={name}><code>{name}</code><span>{String(value)}</span></div>)}</div>
      )}
    </section>
  );
}

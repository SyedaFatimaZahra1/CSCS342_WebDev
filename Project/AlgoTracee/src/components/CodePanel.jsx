import { forwardRef, useImperativeHandle, useRef } from "react";

const CodePanel = forwardRef(function CodePanel({ code, currentLine }, ref) {
  const containerRef = useRef(null);
  const lineRefs = useRef({});
  useImperativeHandle(ref, () => ({
    scrollToActiveLine(line) {
      if (!line) return;
      lineRefs.current[line]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    },
  }));
  const lines = code.split("\n");
  return (
    <section className="code-panel">
      <div className="visualizer-panel-heading"><div><span className="panel-kicker">SOURCE CODE</span><h2>Python program</h2></div><span className="code-language">PYTHON</span></div>
      <div className="code-scroll" ref={containerRef}>
        <pre className="code-lines" aria-label="Python source code">
          {lines.map((line, index) => {
            const number = index + 1;
            const active = number === currentLine;
            return <div key={number} ref={(node) => { lineRefs.current[number] = node; }} className={`code-line${active ? " active" : ""}`} aria-current={active ? "step" : undefined}><span className="code-line-marker">{active ? "▶" : ""}</span><span className="code-line-number">{number}</span><code>{line || " "}</code></div>;
          })}
        </pre>
      </div>
    </section>
  );
});

export default CodePanel;

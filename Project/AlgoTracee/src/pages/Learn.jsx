import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { apiRequest } from "../api";
import Navbar from "../components/Navbar";

const TOPICS = [
  {
    key: "array",
    label: "Array",
    title: "Arrays",
    description:
      "An array stores multiple values in an ordered sequence. Each value has an index, starting at 0, so you can access an item directly when you know its position. In Python, lists are commonly used as dynamic arrays.",
    operations: [
      ["Access an item by index", "O(1)"],
      ["Search for a value", "O(n)"],
      ["Insert at an arbitrary index", "O(n)"],
      ["Delete at an arbitrary index", "O(n)"],
    ],
  },
  {
    key: "stack",
    label: "Stack",
    title: "Stacks",
    description:
      "A stack follows Last In, First Out (LIFO). The last item added is the first item removed. Think of a stack of plates: you place a plate on top and take the top plate off first.",
    operations: [
      ["Push (add to the top)", "O(1)"],
      ["Pop (remove the top)", "O(1)"],
      ["Peek (view the top)", "O(1)"],
      ["Search for a value", "O(n)"],
    ],
  },
  {
    key: "queue",
    label: "Queue",
    title: "Queues",
    description:
      "A queue follows First In, First Out (FIFO). The first item added is the first item removed. It works like a line of people: new people join at the rear and the person at the front leaves first.",
    operations: [
      ["Enqueue (add at the rear)", "O(1)"],
      ["Dequeue (remove from the front)", "O(1)"],
      ["View the front item", "O(1)"],
      ["Search for a value", "O(n)"],
    ],
  },
  {
    key: "linkedlist",
    label: "Linked List",
    title: "Linked Lists",
    description:
      "A linked list is made of nodes. Each node stores a value and a link to the next node. Unlike an array, its nodes do not need to sit next to each other in memory. You follow the links to move through the list.",
    operations: [
      ["Access an item by position", "O(n)"],
      ["Search for a value", "O(n)"],
      ["Insert at the head", "O(1)"],
      ["Delete at the head", "O(1)"],
    ],
  },
];

function normalizeStructure(value) {
  const normalized = String(value || "").toLowerCase().replaceAll("_", "").replaceAll("-", "");
  if (normalized === "linkedlist") return "linkedlist";
  return normalized;
}

function getSampleForTopic(samples, topicKey) {
  return samples.find(
    (sample) => normalizeStructure(sample.structure) === topicKey
  );
}

export default function Learn() {
  const navigate = useNavigate();
  const [activeKey, setActiveKey] = useState("array");
  const [samples, setSamples] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSamples() {
      setLoading(true);
      setError("");

      try {
        const result = await apiRequest("/samples/");
        if (active) {
          setSamples(Array.isArray(result) ? result : []);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.message || "Unable to load the sample library.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSamples();
    return () => {
      active = false;
    };
  }, []);

  const topic = useMemo(
    () => TOPICS.find((item) => item.key === activeKey) || TOPICS[0],
    [activeKey]
  );
  const matchingSample = getSampleForTopic(samples, topic.key);

  function trySample() {
    if (!matchingSample?.id) return;
    navigate(`/visualize/sample/${encodeURIComponent(matchingSample.id)}`);
  }

  return (
    <>
      <Navbar />
      <main className="learn-page">
        <header className="learn-heading">
          <span className="dashboard-eyebrow">LEARNING LIBRARY</span>
          <h1>Learn data structures</h1>
          <p>
            Start with the basics, review common operations and their time
            complexity, then open a real AlgoTrace sample to see the structure
            in action.
          </p>
        </header>

        <div className="learn-tabs" role="tablist" aria-label="Data structures">
          {TOPICS.map((item) => (
            <button
              key={item.key}
              id={`learn-tab-${item.key}`}
              type="button"
              role="tab"
              aria-selected={activeKey === item.key}
              aria-controls="learn-topic-panel"
              className={`learn-tab${activeKey === item.key ? " active" : ""}`}
              onClick={() => setActiveKey(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <section
          id="learn-topic-panel"
          className="learn-topic-card"
          role="tabpanel"
          aria-labelledby={`learn-tab-${topic.key}`}
        >
          <div className="learn-topic-copy">
            <span className="learn-topic-kicker">DATA STRUCTURE</span>
            <h2>{topic.title}</h2>
            <p>{topic.description}</p>
          </div>

          <div className="learn-complexity">
            <h3>Common operations and time complexity</h3>
            <p className="learn-table-note">
              These are typical time complexities for the operations shown.
            </p>
            <div className="learn-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Operation</th>
                    <th scope="col">Time complexity</th>
                  </tr>
                </thead>
                <tbody>
                  {topic.operations.map(([operation, complexity]) => (
                    <tr key={operation}>
                      <td>{operation}</td>
                      <td><code>{complexity}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="learn-try-row">
            <div>
              <h3>Ready to see it in action?</h3>
              {loading ? (
                <p>Checking available backend samples…</p>
              ) : error ? (
                <p className="learn-inline-error">{error}</p>
              ) : matchingSample ? (
                <p>Try: {matchingSample.title}</p>
              ) : (
                <p>No sample for this structure is currently available.</p>
              )}
            </div>
            <button
              type="button"
              className="dashboard-primary-button"
              onClick={trySample}
              disabled={loading || Boolean(error) || !matchingSample}
            >
              Try it
            </button>
          </div>
        </section>
      </main>
    </>
  );
}


import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";

export default function Landing() {
  return (
    <>
      <Navbar />

      <main className="landing-page">
        <section className="landing-content">
          <span className="auth-eyebrow">
            INTERACTIVE DSA LEARNING PLATFORM
          </span>

          <h1>
            Understand code.
            <br />
            <span>One step at a time.</span>
          </h1>

          <p>
            Explore Python execution through step-by-step
            visualizations of arrays, stacks, queues and
            linked lists.
          </p>

          <div className="landing-actions">
            <Link to="/register" className="auth-submit">
              Get started
            </Link>

            <Link to="/login" className="landing-secondary">
              Log in
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}

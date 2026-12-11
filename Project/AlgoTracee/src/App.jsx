import { Routes, Route, Link } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Visualizer from "./pages/Visualizer";
import Learn from "./pages/Learn";

import ProtectedRoute from "./components/ProtectedRoute";

import "./auth.css";
import "./dashboard.css";
import "./learn.css";

function NotFound() {
  return (
    <main className="auth-loading">
      <h1>Page not found</h1>
      <Link to="/">Return to homepage</Link>
    </main>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/learn" element={<Learn />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/visualize/:id" element={<Visualizer />} />
        <Route path="/visualize/sample/:sampleId" element={<Visualizer />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

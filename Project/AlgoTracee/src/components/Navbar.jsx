import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <header className="site-navbar">
      <Link to="/" className="brand">
        <span className="brand-mark">A</span>
        <span>AlgoTrace</span>
      </Link>

      <nav className="navbar-links" aria-label="Main navigation">
        <Link to="/learn">Learn</Link>
        {isAuthenticated ? (
          <>
            <Link to="/dashboard">Dashboard</Link>
            <span className="navbar-username">{user?.username}</span>
            <button
              className="navbar-logout"
              onClick={handleLogout}
              type="button"
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register" className="navbar-register">
              Create account
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

import { Link, useLocation } from "react-router-dom";
import ThemeToggle from "./ThemeToggle";
import { useAuth } from "../../context/AuthContext";
import { pageTitles } from "./navItems";

function Topbar() {
  const { pathname } = useLocation();
  const { user } = useAuth();

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const initials = user?.displayName
    ? user.displayName
        .split(" ")
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "";

  const title = pageTitles[pathname] || (pathname.endsWith("/edit") ? "Edit medicine" : "MediOne");

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <h2>{title}</h2>
        <p>{today}</p>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />
        <Link to="/profile" className="user-avatar" aria-label="Your profile">
          {initials}
        </Link>
      </div>
    </header>
  );
}

export default Topbar;

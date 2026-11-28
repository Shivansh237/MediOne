import { useLocation } from "react-router-dom";
import { Bell } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import { useAuth } from "../../context/AuthContext";

const pageTitles = {
  "/elder/today": "Dashboard",
  "/elder/medicines": "Medicines",
  "/elder/medicines/new": "Add Medicine",
  "/elder/history": "Dose History",
  "/elder/assistant": "AI Assistant",
  "/caregiver/dashboard": "Caregiver Dashboard",
  "/profile": "Your Profile",
};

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

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <h2>{pageTitles[pathname] || "Medicine Companion"}</h2>
        <p>{today}</p>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />

        <button className="notification-button" aria-label="Notifications">
          <Bell size={19} />
          <span className="notification-dot" />
        </button>

        <div className="user-avatar">{initials}</div>
      </div>
    </header>
  );
}

export default Topbar;

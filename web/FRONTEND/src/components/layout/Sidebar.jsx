import { NavLink } from "react-router-dom";
import {
  HeartPulse,
  LayoutDashboard,
  MessageCircle,
  CalendarDays,
  UserRound,
  Clock,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const elderNav = [
  { name: "Today", path: "/elder/today", icon: LayoutDashboard },
  { name: "Medicines", path: "/elder/medicines", icon: CalendarDays },
  { name: "History", path: "/elder/history", icon: Clock },
  { name: "AI Assistant", path: "/elder/assistant", icon: MessageCircle },
  { name: "Profile", path: "/profile", icon: UserRound },
];

const caregiverNav = [
  { name: "Dashboard", path: "/caregiver/dashboard", icon: LayoutDashboard },
  { name: "Profile", path: "/profile", icon: UserRound },
];

function Sidebar() {
  const { user } = useAuth();
  const navItems = user?.role === "CAREGIVER" ? caregiverNav : elderNav;

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">
          <HeartPulse size={23} />
        </div>
        <span>Medicine Companion</span>
      </div>

      <p className="nav-heading">MENU</p>

      <nav className="sidebar-nav">
        {navItems.map(({ name, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          >
            <Icon size={20} />
            <span>{name}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-footer-icon">
          <HeartPulse size={18} />
        </div>
        <div>
          <strong>Your health matters</strong>
          <p>Stay consistent, stay healthy.</p>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;

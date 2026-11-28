import { NavLink } from "react-router-dom";
import {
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
  { name: "Profile", path: "/profile", icon: UserRound },
];

const caregiverNav = [
  { name: "Dashboard", path: "/caregiver/dashboard", icon: LayoutDashboard },
  { name: "Profile", path: "/profile", icon: UserRound },
];

function MobileNav() {
  const { user } = useAuth();
  const navItems = user?.role === "CAREGIVER" ? caregiverNav : elderNav;

  return (
    <nav className="mobile-nav">
      {navItems.map(({ name, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) =>
            `mobile-nav-link ${isActive ? "active" : ""}`
          }
        >
          <Icon size={21} />
          <span>{name}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default MobileNav;

import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { caregiverNav, elderNav } from "./navItems";

function MobileNav() {
  const { user } = useAuth();
  const navItems = user?.role === "CAREGIVER" ? caregiverNav : elderNav;

  return (
    <nav className="mobile-nav" aria-label="Main">
      {navItems.map(({ name, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path !== "/elder/medicines"}
          className={({ isActive }) => `mobile-nav-link ${isActive ? "active" : ""}`}
        >
          <Icon size={22} />
          <span>{name}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default MobileNav;

import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import MobileNav from "./MobileNav";
import OfflineBanner from "../ui/OfflineBanner";
import useOnlineStatus from "../../hooks/useOnlineStatus";
import { useElderId } from "../../hooks/useMedications";

function AppLayout() {
  const elderId = useElderId();
  const status = useOnlineStatus(elderId);

  return (
    <div className="app-layout">
      <a href="#main" className="skip-link">Skip to content</a>
      <Sidebar />

      <div className="app-main">
        <Topbar />
        <OfflineBanner {...status} />

        <main className="page-content" id="main">
          <Outlet />
        </main>

        <MobileNav />
      </div>
    </div>
  );
}

export default AppLayout;

import { useLocation, useOutlet } from "react-router-dom";
import { useTheme } from "../../context/useTheme";
import Map3DShell from "../map3d/Map3DShell";
import Navbar from "./Navbar";

export default function AppLayout() {
  const location = useLocation();
  const currentOutlet = useOutlet();
  const { uiMode } = useTheme();

  if (uiMode === "map3d") {
    return <Map3DShell>{currentOutlet}</Map3DShell>;
  }

  return (
    <div className="app-shell">
      <Navbar />
      <div className="app-body">
        <main className="main-content">
          <div className="tab-transition-stage">
            <div key={location.pathname} className="tab-page-pane tab-page-enter">
              {currentOutlet}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

import { requireStaff } from "@/lib/auth/session";
import { Brand } from "@/components/ui";
import { Navigation } from "@/components/navigation";
import { logoutAction } from "@/app/actions/auth";
import { LogOut, ShieldCheck, MapPin } from "lucide-react";
import { getRoleLabel } from "@/lib/navigation-config";
export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireStaff();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-caption">WORKSPACE</div>
        <Navigation role={profile.role} />
        <div className="sidebar-bottom">
          <div className="property-label">
            <MapPin size={16} />
            <div>
              <strong>Unistay Boys PG</strong>
              <span>Kanmanike, Bengaluru</span>
            </div>
          </div>
          <div className="secure-label">
            <ShieldCheck size={14} /> Staff-only workspace
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="location-text">
            A place for everything. A better stay.
          </span>
          <div className="staff-chip">
            <span className="avatar">
              {profile.display_name.slice(0, 1).toUpperCase()}
            </span>
            <div className="staff-meta">
              <strong>{profile.display_name}</strong>
              <span className="role-pill">{getRoleLabel(profile.role)}</span>
            </div>
            <form action={logoutAction}>
              <button
                className="icon-button"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={17} />
              </button>
            </form>
          </div>
        </header>
        <main id="main" className="main-content">
          {children}
        </main>
        <footer className="workspace-footer">
          <span>UniStay Desk</span>
          <span>Resident operations · Kanmanike</span>
        </footer>
      </div>
    </div>
  );
}

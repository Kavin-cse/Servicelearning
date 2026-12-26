"use client";
import { useEffect, useState } from "react";
import { Moon, Sun, Download } from "lucide-react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export function Preferences() {
  const [dark, setDark] = useState(false);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    const handler = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    const clear = () => setInstall(null);
    window.addEventListener("appinstalled", clear);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {
          console.warn("UniStay offline support is unavailable.");
        });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  function toggle() {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    setDark(next);
    try {
      localStorage.setItem("unistay-theme", next ? "dark" : "light");
    } catch {}
  }
  return (
    <div className="preferences">
      {install && (
        <button
          className="icon-button"
          aria-label="Install UniStay Desk"
          title="Install app"
          onClick={async () => {
            setInstall(null);
            await install.prompt();
          }}
        >
          <Download size={18} />
        </button>
      )}
      <button
        className="icon-button"
        aria-label={dark ? "Use light mode" : "Use dark mode"}
        title={dark ? "Use light mode" : "Use dark mode"}
        onClick={toggle}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </div>
  );
}

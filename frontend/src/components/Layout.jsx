import React, { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  BrainCircuit,
  Building2,
  Database,
  FileDown,
  Info,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  ShoppingBasket,
  Sun,
  X,
} from "lucide-react";
import { fetchHealth } from "../services/api";

const NAV_ITEMS = [
  { to: "/", label: "Overview Dashboard", icon: LayoutDashboard },
  { to: "/outlets", label: "Comparative Outlet Analysis", icon: Building2 },
  { to: "/sales-analytics", label: "Sales Analytics", icon: BarChart3 },
  { to: "/products-categories", label: "Product & Category Analysis", icon: Layers },
  { to: "/mrp-basket", label: "Product MRP & Basket", icon: ShoppingBasket },
  { to: "/ml-prediction", label: "ML Sales Prediction", icon: BrainCircuit },
  { to: "/datasets", label: "Dataset Management", icon: Database },
  { to: "/reports", label: "Reports & Power BI", icon: FileDown },
  { to: "/about", label: "About Project", icon: Info },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [apiStatus, setApiStatus] = useState({
    online: null,
    records: 0,
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    async function checkBackend() {
      try {
        const h = await fetchHealth();
        if (active) {
          setApiStatus({
            online: true,
            records: h?.sales_records ?? 0,
          });
        }
      } catch {
        if (active) {
          setApiStatus({ online: false, records: 0 });
        }
      }
    }
    checkBackend();
    window.addEventListener("bigmart:dataset-updated", checkBackend);
    return () => {
      active = false;
      window.removeEventListener("bigmart:dataset-updated", checkBackend);
    };
  }, []);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-300">
            Big Mart BI &amp; ML
          </p>
          <h1 className="mt-0.5 text-sm font-bold leading-snug text-white">
            Outlet Sales Analytics
          </h1>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="whitespace-normal leading-snug">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4 text-xs">
        <div className="rounded-lg bg-white/5 p-3">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">FastAPI Backend</span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                apiStatus.online === true
                  ? "text-emerald-400"
                  : apiStatus.online === false
                  ? "text-rose-400"
                  : "text-amber-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiStatus.online === true
                    ? "bg-emerald-400"
                    : apiStatus.online === false
                    ? "bg-rose-400"
                    : "bg-amber-300"
                }`}
              />
              {apiStatus.online === true
                ? "Connected"
                : apiStatus.online === false
                ? "Offline"
                : "Connecting"}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-slate-400">Big Mart Records</span>
            <span className="font-semibold text-blue-300">
              {apiStatus.records ? apiStatus.records.toLocaleString("en-IN") : "—"}
            </span>
          </div>
          <p className="mt-2 border-t border-white/10 pt-2 text-[10px] leading-snug text-slate-400">
            Currency Assumption: Monetary metrics formatted in Indian Rupees (₹ / INR).
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <aside className="hidden w-72 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {SidebarContent}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{SidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug text-navy-800 dark:text-blue-200">
                Comparative Retail Outlet Sales Analysis and ML-Based Sales Prediction of Big Mart Using Power BI
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                10 Big Mart Outlets · 1,559 Unique Products ·{" "}
                {(apiStatus.records || 8523).toLocaleString("en-IN")} Historical Records
              </p>
            </div>
          </div>

          <button
            onClick={() => setDarkMode((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            aria-label="Toggle color mode"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-navy-700" />}
            <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

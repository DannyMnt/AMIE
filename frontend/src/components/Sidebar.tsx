import { NavLink } from "react-router-dom"

export function Sidebar() {
  return (
    <aside className="w-64 border-r bg-card flex flex-col">
      <div className="p-6">
        <h1 className="text-lg font-semibold">AMIE</h1>
      </div>

      <nav className="flex-1 px-3">
        <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground">
          MENU
        </p>
        <NavLink
          to="/upload"
          className={({ isActive }) =>
            `block rounded-md px-3 py-2 text-sm ${
              isActive ? "bg-accent text-accent-foreground font-medium" : "hover:bg-accent/50"
            }`
          }
        >
          New meeting
        </NavLink>
      </nav>

      <div className="p-4 text-xs text-muted-foreground flex items-center gap-2">
        <div className="h-2 w-2 rounded-full bg-green-500" />
        All processing stays on your device
      </div>
    </aside>
  )
}
import { Moon, Sun } from "lucide-react"
import { useTheme } from "./theme-provider"

export function ThemeToggle({ className = "" }) {
  const { theme, setTheme } = useTheme()

  return (
    <button
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      className={`inline-flex items-center justify-center rounded-md p-2 hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring relative w-9 h-9 ${className || "text-foreground"}`}
      aria-label="Toggle theme"
    >
      <Sun className="h-5 w-5 absolute scale-100 transition-all dark:scale-0" />
      <Moon className="h-5 w-5 absolute scale-0 transition-all dark:scale-100" />
    </button>
  )
}

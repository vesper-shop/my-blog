export type Theme = "light" | "dark";

export const themeStorageKey = "my-blog:theme";

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
  root.getBoundingClientRect();
  requestAnimationFrame(() => root.classList.remove("theme-switching"));
}

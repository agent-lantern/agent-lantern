export type Theme = 'dark' | 'light'

const KEY = 'am-theme'

export function initTheme() {
  const saved = (localStorage.getItem(KEY) ?? 'light') as Theme
  document.documentElement.dataset.theme = saved
}

export function toggleTheme() {
  const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  localStorage.setItem(KEY, next)
  window.dispatchEvent(new CustomEvent('theme-change', { detail: next }))
}

export function getTheme(): Theme {
  return (document.documentElement.dataset.theme ?? 'light') as Theme
}

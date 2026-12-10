// Tool output and code examples are not a delivered, clickable chat link.
export function hasStartupLink(text, dashboard, label) {
  const prose = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...prose.matchAll(new RegExp(`\\[${escaped}\\]\\(<?([^>\\n]*?)>?\\)`, 'g'))].some(match => {
    try { return decodeURIComponent(match[1]) === dashboard; } catch { return false; }
  });
}

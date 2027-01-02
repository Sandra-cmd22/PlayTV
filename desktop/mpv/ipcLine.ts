/** Uma linha JSON do socket IPC do mpv (`--input-ipc-server`). */
export function parseMpvIpcLine(line: string): unknown | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

export function formatMpvCommand(command: unknown[]): string {
  return `${JSON.stringify({ command })}\n`;
}
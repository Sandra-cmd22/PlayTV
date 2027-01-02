export type DriveHtmlBlockReason = 'quota_exceeded' | 'virus_scan' | 'unknown_html';

export function classifyDriveHtmlBlock(html: string): DriveHtmlBlockReason {
  const low = html.toLowerCase();
  if (low.includes('quota exceeded') || low.includes('too many users') || low.includes('download quota')) {
    return 'quota_exceeded';
  }
  if (low.includes('virus scan') || low.includes("can't scan this file")) {
    return 'virus_scan';
  }
  return 'unknown_html';
}

export function driveBlockErrorCode(reason: DriveHtmlBlockReason): string {
  switch (reason) {
    case 'quota_exceeded':
      return 'drive_quota_exceeded';
    case 'virus_scan':
      return 'drive_virus_scan_html';
    default:
      return 'drive_not_streamable';
  }
}

export function driveBlockHttpStatus(reason: DriveHtmlBlockReason): number {
  return reason === 'quota_exceeded' ? 429 : 502;
}
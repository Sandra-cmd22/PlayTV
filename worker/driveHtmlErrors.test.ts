import { describe, expect, it } from 'vitest';
import { classifyDriveHtmlBlock, driveBlockErrorCode } from './driveHtmlErrors';

describe('classifyDriveHtmlBlock', () => {
  it('detecta quota exceeded', () => {
    expect(
      classifyDriveHtmlBlock('<html><title>Google Drive - Quota exceeded</title></html>'),
    ).toBe('quota_exceeded');
    expect(driveBlockErrorCode('quota_exceeded')).toBe('drive_quota_exceeded');
  });

  it('detecta virus scan', () => {
    expect(classifyDriveHtmlBlock("can't scan this file for viruses")).toBe('virus_scan');
  });
});
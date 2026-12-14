import { idbGetAttachments, idbGetEntries } from "./idb";
import type { JournalAttachment, JournalEntry } from "../types/journal";

export interface LocalJournalExport {
  scope: string;
  exportedAt: string;
  entries: JournalEntry[];
  attachments: JournalAttachment[];
}

export async function exportLocalJournal(scope: string): Promise<Blob> {
  const [entries, attachments] = await Promise.all([
    idbGetEntries(scope),
    idbGetAttachments(scope),
  ]);
  const payload: LocalJournalExport = {
    scope,
    exportedAt: new Date().toISOString(),
    entries,
    attachments,
  };
  return new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
}

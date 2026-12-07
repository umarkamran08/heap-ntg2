import { type PageActionHandler } from '../core/types';
import { sendPrompt, waitForAgentResponseCompletion } from '../core/actions';
import { sleep } from '../core/overlays/cursor';
import { glideTo } from '../core/glide-click';

/** Vue Frontend Tools: the agent calls filter_incidents and "Current filter" changes. */
export const runVueFrontendToolsAction: PageActionHandler = async (page, config, _root, ctx) => {
  const label = page.getByText(/Current filter:/).first();
  const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const changed = await page
    .waitForFunction(() => !/Current filter: all\b/.test(document.body.innerText), null, { timeout: 60000 })
    .then(() => true)
    .catch(() => false);
  if (!changed) ctx.fail('filter_incidents never ran: "Current filter" stayed "all".');
  try {
    await waitForAgentResponseCompletion(page, 2500, msgCount);
  } catch (e) {
    ctx.warn(`Reply did not complete cleanly: ${String(e).slice(0, 160)}`);
  }
  await glideTo(page, label, 3000);
  await sleep(1500);
};

import { type Page } from 'playwright';
import { runStandardAction } from '../core/actions';
import { registerDocEvidence } from '../core/doc-evidence';
import { loadFindings } from '../core/findings';
import { mark } from '../core/timeline';
import { voiceGate } from '../core/voice';
import { closeNotepad, openNotepad, typeInNotepad } from '../core/overlays/notepad';
import { beforeNotepad } from '../core/finding-flow';
import { humanizeNote } from '../core/overlays/note-style';

// Each finding's doc evidence and Notepad note sit on its page in assignment.json (`finding`).
export const { FINDING_NOTES, FINDING_EVIDENCE, KNOWN_ISSUE } = loadFindings();
// Highlighted in the doc step (before the IDE). This repo has no level-2 (KNOWN_ISSUE) pages today.
registerDocEvidence(FINDING_EVIDENCE, { skip: KNOWN_ISSUE });

const TYPING = { charDelayMs: 34, jitter: 0.65, thinkChance: 0.05 };

/** Finding clips end with the finding pasted into Notepad (humanized), with timeline marks. */
export async function writeFindingNote(page: Page, note: string | undefined, fileName: string): Promise<void> {
  if (!note) return;
  await beforeNotepad(page); // v2 finding flow only (AUTORECORDER §2c): a server's error terminal before the note
  await voiceGate('notepad');
  mark('notepad');
  await openNotepad(page, fileName);
  await typeInNotepad(page, humanizeNote(note), TYPING);
  await closeNotepad(page, 4000);
  mark('notepad-closed');
}

export const runVueQuickstartAction: PageActionHandler = async (page, config, root, ctx) => {
  try {
    await runStandardAction(page, config, root, ctx);
  } finally {
    await writeFindingNote(page, FINDING_NOTES[config.id], 'finding-vue-quickstart.txt');
  }
};

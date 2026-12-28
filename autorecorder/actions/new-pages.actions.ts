/**
 * Finding clips for the Vue pages added 2026-11-10 (AUTORECORDER.md section 2): demo, then the
 * faulty doc text drag-selected, then the hurried Notepad note. Problem text: FINDINGS.md entries.
 * Evidence texts were checked against the rendered doc pages (2026-11-10).
 */
import { type Locator, type Page } from 'playwright';
import { type ActionContext, type PageActionHandler, type PageRecordConfig } from '../core/types';
import { DEFAULT_ASSISTANT_MESSAGE_SELECTOR, runStandardAction, sendPrompt } from '../core/actions';
import { sleep } from '../core/overlays/cursor';
import { FINDING_NOTES, writeFindingNote } from './antigravity.actions';
import { glideClick, glideTo, visibleWithin } from '../core/glide-click';
import { checkpoint, mark, probeText } from '../core/timeline';
import { voiceGate } from '../core/voice';

type Demo = (page: Page, config: PageRecordConfig, root: string, ctx: ActionContext) => Promise<void>;

/** Doc evidence and Notepad note: the page's `finding` in assignment.json; only the demo is kept here. */
interface NewFinding { demo?: Demo }

/** Send the prompt, then wait for `text` to show (or give up after `ms`). */
async function promptAndWaitFor(page: Page, config: PageRecordConfig, text: RegExp, ms: number): Promise<boolean> {
  await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const el = page.getByText(text).first();
  const ok = await el.waitFor({ state: 'visible', timeout: ms }).then(() => true).catch(() => false);
  await voiceGate('result');
  mark('result');
  if (ok) await glideTo(page, el, 3000);
  return ok;
}

export const NEW_FINDINGS: Record<string, NewFinding> = {
  // FINDINGS.md #30 (review 2026-11-24: the page's own test fails, 2 CI runs)
  'shared-state-rendering': {
    // The doc's check is data-done on the item (not styled, so read it): the reply alone can claim success.
    demo: async (page, config, root, ctx) => {
      await runStandardAction(page, config, root, ctx);
      await sleep(3000);
      const item = page.locator('li', { hasText: 'Build a prototype' }).first();
      const done = await item.getAttribute('data-done').catch(() => null);
      void checkpoint('canvas', 'prototype item data-done == true', () => `data-done=${done}`, { ok: () => done === 'true' });
      await glideTo(page, item, 2500).catch(() => {});
      if (done !== 'true') ctx.fail(`prototype item still data-done=${done} after the agent turn`);
    },
  },
  // FINDINGS.md #47 (re-audit 2026-11-20: blocker is the missing Vue delegation log; httpx / _common are minor)
  subagents: {
    // The supervisor delegates to three sub-agents before it answers: give it two minutes.
    demo: async (page, config, _root, ctx) => {
      if (!(await promptAndWaitFor(page, config, /scatter|Rayleigh|wavelength/i, 120000))) ctx.fail('The supervisor never replied');
    },
  },
};

// Each finding's doc evidence is highlighted in the doc step (before the IDE): registered in antigravity.actions.ts.

export const runNewFindingAction: PageActionHandler = async (page, config, root, ctx) => {
  const f = NEW_FINDINGS[config.id];
  try {
    await (f.demo ?? runStandardAction)(page, config, root, ctx);
  } finally {
    await writeFindingNote(page, FINDING_NOTES[config.id], `finding-${config.id}.txt`);
  }
};

/** Fully Headless UI (✅): the doc's own <input aria-label="Message"> + Send button, replies as <article data-role>. */
export const runHeadlessUiAction: PageActionHandler = async (page, config, _root, ctx) => {
  await sendPrompt(page, config.prompt, {
    inputSelector: 'input[aria-label="Message"]',
    submitSelector: 'button[type="submit"]',
    messageSelector: 'article[data-role="assistant"]',
    timeoutMs: 15000,
  });
  const reply = page.locator('article[data-role="assistant"]').last();
  const ok = await page
    .waitForFunction(() => [...document.querySelectorAll('article[data-role="assistant"]')].some((a) => (a.textContent ?? '').trim().length > 2), null, { timeout: 60000 })
    .then(() => true)
    .catch(() => false);
  if (!ok) ctx.fail('No assistant reply rendered in the headless chat');
  else await glideTo(page, reply, 3000);
};

/** Human in the Loop (✅): the time picker card appears in the chat; pick a slot. */
export const runHitlAction: PageActionHandler = async (page, config, _root, ctx) => {
  if (!(await promptAndWaitFor(page, config, /Pick a time/, 90000))) return ctx.fail('No time picker card showed up');
  const slot = page.getByRole('button', { name: /Tomorrow/ }).first();
  if (await slot.isVisible().catch(() => false)) {
    const before = await page.evaluate(() => document.body.innerText.length);
    await glideClick(page, slot);
    // Review 2026-11-24: the take ended while the agent was still answering; wait for the follow-up reply to land and settle.
    let last = before, stable = 0, grew = false;
    for (let i = 0; i < 90 && stable < 5; i++) {
      await sleep(1000);
      const n = await page.evaluate(() => document.body.innerText.length).catch(() => last);
      if (n > before + 20) grew = true;
      stable = grew && n === last ? stable + 1 : 0;
      last = n;
    }
    if (!grew) ctx.warn('No agent reply after picking a time');
    await sleep(2000);
  }
};

/** Asked after the click; it never names the tone, so only the shared state can give the answer. */
const TONE_PROMPT = 'which answer tone did i pick in the app';

/** Shared State, both ways: the agent writes a note the UI shows, then the UI's button writes a preference the agent reads. */
export const runSharedStateAction: PageActionHandler = async (page, config, root, ctx) => {
  await runStandardAction(page, config, root, ctx);
  const note = page.locator('ul').first().locator('li').filter({ hasText: /green/i }).first();
  const noted = await visibleWithin(note, 10_000);
  void checkpoint('note', 'the note the agent saved shows in the app', () => probeText(note), { ok: () => noted });
  if (!noted) {
    ctx.fail('The agent replied, but its note never showed in the app.');
    return;
  }
  await glideTo(page, note, 1500);
  mark('click', 'Prefer concise answers');
  await glideClick(page, page.getByRole('button', { name: 'Prefer concise answers' }));
  await sleep(1200);
  await runStandardAction(page, { ...config, prompt: TONE_PROMPT }, root, ctx);
  const reply = page.locator(DEFAULT_ASSISTANT_MESSAGE_SELECTOR).filter({ hasText: /\S/ }).last();
  const text = (await reply.textContent().catch(() => '')) ?? '';
  const read = /concise/i.test(text);
  void checkpoint('tone', 'the agent names the tone set by the button (concise)', () => text, { ok: () => read });
  if (!read) ctx.fail(`The agent did not see the preference set in the app: "${text.trim().slice(0, 120)}"`);
};

// ---------------------------------------------------------------------------------------------
// Threads pages, tested with the CopilotKit Intelligence key (2026-11-10). Runtime:
// my-copilot-app/server.threads.ts on 8164 (the headless page's server.ts). Threads are per user
// and persist between runs, so older rows can already be listed.
// ---------------------------------------------------------------------------------------------
const DRAWER_ROW = 'copilotkit-threads-drawer li[role="option"][data-thread-id]';
const promptHead = (config: PageRecordConfig) => config.prompt.slice(0, 24);

/** The prompt's bubble in the chat (never the thread's row in the sidebar, which has the same text). */
const chatPrompt = (page: Page, config: PageRecordConfig) =>
  page.locator('[data-testid="copilot-user-message"]').filter({ hasText: config.prompt });

/** Threads Drawer: chat once, the thread is listed, New Conversation resets the chat, the row replays it. */
export const runThreadsDrawerAction: PageActionHandler = async (page, config, root, ctx) => {
  await page.locator('copilotkit-threads-drawer').first().waitFor({ state: 'attached', timeout: 30000 }).catch(() => {});
  await sleep(3000); // the drawer loads its list
  const rowsBefore = await page.locator(DRAWER_ROW).count();
  await runStandardAction(page, config, root, ctx);
  const listed = await page
    .waitForFunction((n) => (document.querySelector('copilotkit-threads-drawer')?.shadowRoot
      ?.querySelectorAll('li[role="option"][data-thread-id]').length ?? 0) > n, rowsBefore, { timeout: 45000, polling: 500 })
    .then(() => true)
    .catch(() => false);
  void checkpoint('thread', 'the new conversation is listed in the drawer', async () => `${await page.locator(DRAWER_ROW).count()} row(s), was ${rowsBefore}`, {
    ok: () => listed,
  });
  if (!listed) {
    ctx.fail('The Threads Drawer did not list the new conversation.');
    return;
  }
  await sleep(4000); // the thread name fills in
  await glideTo(page, page.locator(DRAWER_ROW).first(), 2000);
  mark('click', 'New Conversation');
  await glideClick(page, page.getByText('New Conversation', { exact: true }).first());
  const userBubble = chatPrompt(page, config).first();
  const reset = await userBubble.waitFor({ state: 'hidden', timeout: 15000 }).then(() => true).catch(() => false);
  void checkpoint('new', '"New Conversation" clears the chat', async () => reset);
  if (!reset) ctx.fail('"New Conversation" did not reset the chat.');
  await sleep(2500);
  mark('click', 'reopen thread');
  const mine = page.locator(DRAWER_ROW).filter({ hasText: promptHead(config) });
  await glideClick(page, (await mine.count()) > 0 ? mine.first() : page.locator(DRAWER_ROW).first());
  const replayed = await userBubble.waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  void checkpoint('replay', 'selecting the thread replays its history', () => probeText(chatPrompt(page, config)));
  if (!replayed) ctx.fail('Selecting the thread in the drawer did not replay its conversation.');
  await sleep(2500);
  // The page's own "New conversation" toolbar button (useCopilotChatConfiguration().startNewThread()).
  mark('click', 'own New conversation button');
  await glideClick(page, page.getByRole('button', { name: 'New conversation', exact: true }).first());
  const ownReset = await userBubble.waitFor({ state: 'hidden', timeout: 15000 }).then(() => true).catch(() => false);
  void checkpoint('new-button', 'the own "New conversation" button clears the chat', async () => ownReset);
  if (!ownReset) ctx.fail('The own "New conversation" button did not reset the chat.');
  await sleep(3000);
};

/** The take's second conversation on Headless Threads (the first is the page's own prompt). */
const SECOND_THREAD_PROMPT = 'tell me about coral reefs';

/**
 * Headless Threads: two conversations made in this take (the page shows no "new thread" button, so the second one
 * starts after a page reload), then switch to the first and back; each must show its own messages.
 * HARNESS (2026-12-22): it used to click any older row. The one it hit, "Second thread about tide pools", was left by
 * an earlier run with no reply, and opening it showed CopilotKit's "Agent run failed" popup. The popup is never
 * closed or hidden: seen on this take's own threads, it fails the take.
 */
export const runHeadlessThreadsAction: PageActionHandler = async (page, config, root, ctx) => {
  // The doc's ThreadSidebar: <li><button>{name}</button><button>Rename</button><button>Archive</button><button>Delete</button></li>
  const rows = page.locator('li:has(> button:text-is("Rename")) > button:first-child');
  // The list is sorted by recent activity, so the first row with a prompt's text is this take's own.
  const row = (prompt: string) => rows.filter({ hasText: prompt.slice(0, 20) }).first();
  const bubble = (prompt: string) => page.getByText(prompt).and(page.locator(':not(li *)')).first(); // the message, not the row named after it
  const reply = page.locator(DEFAULT_ASSISTANT_MESSAGE_SELECTOR).filter({ hasText: /\S/ }).last();
  const seen = (l: Locator, ms: number) => l.waitFor({ state: 'visible', timeout: ms }).then(() => true).catch(() => false);
  const runFailed = async (when: string) => {
    const shown = await page.getByText('Agent run failed').first().isVisible().catch(() => false);
    void checkpoint('no-run-error', `no "Agent run failed" popup ${when}`, async () => !shown);
    if (shown) ctx.fail(`"Agent run failed" popup ${when}.`);
  };

  await runStandardAction(page, config, root, ctx);
  const listed = await seen(row(config.prompt), 45000);
  void checkpoint('thread', 'the useThreads list shows the thread (Rename / Archive / Delete row)', async () => `${await rows.count()} row(s)`, {
    ok: () => listed,
  });
  if (!listed) {
    ctx.fail('The chat ran, but the useThreads list shows no thread for it.');
    return;
  }
  await runFailed('after the first conversation');
  await sleep(2000);

  mark('click', 'reload the page (new thread)');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await seen(rows.first(), 45000);
  await sleep(2000);
  await runStandardAction(page, { ...config, prompt: SECOND_THREAD_PROMPT }, root, ctx);
  const second = await seen(row(SECOND_THREAD_PROMPT), 45000);
  void checkpoint('second-thread', 'the second conversation is listed as its own thread', async () => second);
  if (!second) {
    ctx.fail('The second conversation is not listed as its own thread.');
    return;
  }
  await runFailed('after the second conversation');
  await sleep(2000);

  for (const [prompt, other, label] of [[config.prompt, SECOND_THREAD_PROMPT, 'first'], [SECOND_THREAD_PROMPT, config.prompt, 'second']]) {
    mark('click', `${label} thread`);
    await glideClick(page, row(prompt));
    const replayed = await seen(bubble(prompt), 20000) && await seen(reply, 20000);
    const left = await bubble(other).isHidden().catch(() => true);
    void checkpoint(`replay-${label}`, `clicking the ${label} thread shows its own messages`, () => probeText(reply), { ok: () => replayed && left });
    if (!replayed || !left) ctx.fail(`Clicking the ${label} thread did not show its messages.`);
    await sleep(3000);
    await runFailed(`on the ${label} thread`);
  }
  await sleep(2000);
};

/**
 * MCP Apps (✅ since 2026-11-12): the thing under test is the MCP App frame (Excalidraw) in the chat.
 * The model often ends its turn with only the tool call and no text, so the take waits for the
 * frame instead of a text reply (the standard action would call a silent-but-rendered turn a failure).
 */
export const runMcpAppsAction: PageActionHandler = async (page, config, _root, ctx) => {
  await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const frame = page.locator('iframe').last();
  const shown = await frame.waitFor({ state: 'visible', timeout: 120000 }).then(() => true).catch(() => false);
  void checkpoint('render', 'the MCP App frame renders in the chat', async () => (shown ? 'iframe visible' : null), { ok: () => shown });
  if (!shown) {
    ctx.fail('The MCP App frame never appeared in the chat.');
    return;
  }
  await sleep(8000); // the drawing fills in
  await glideTo(page, frame, 4000);
  await sleep(6000); // an optional text reply after the tool call
};

/** Pausing the Agent for Input (✅ since 2026-11-18): the doc's MeetingPicker shows in the chat; pick the slot. */
export const runUseInterruptAction: PageActionHandler = async (page, config, _root, ctx) => {
  if (!(await promptAndWaitFor(page, config, /Pick a time for/, 90000))) return ctx.fail('No meeting picker showed up');
  const slot = page.getByRole('button', { name: 'Tomorrow at 09:00' }).first();
  if (await slot.isEnabled().catch(() => false)) {
    mark('click', 'Tomorrow at 09:00');
    await glideClick(page, slot);
    await sleep(10000);
  }
};

/** Headless Interrupts: the doc's HeadlessApprovalPanel shows the reason outside the chat; click Approve. */
export const runHeadlessInterruptAction: PageActionHandler = async (page, config, _root, ctx) => {
  await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const approve = page.getByRole('button', { name: 'Approve', exact: true }).first();
  const shown = await approve.waitFor({ state: 'visible', timeout: 90000 }).then(() => true).catch(() => false);
  void checkpoint('render', 'the headless approval panel shows Approve / Reject', async () => (shown ? 'Approve visible' : null), { ok: () => shown });
  if (!shown) return ctx.fail('The headless approval panel never appeared');
  await glideTo(page, approve, 2500);
  mark('click', 'Approve');
  await glideClick(page, approve);
  await sleep(10000);
};

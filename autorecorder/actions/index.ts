/**
 * Which handler serves which page id. Pages not listed here use runStandardAction
 * (send the page's prompt, wait for the reply).
 */
import { type ActionContext, type PageActionHandler, type PageRecordConfig } from '../core/types';
import { runStandardAction } from '../core/actions';
import { type Page } from 'playwright';

import { waitForPageReady } from '../core/page-ready';
import { runVueFrontendToolsAction, runVueQuickstartAction } from './antigravity.actions';
import {
  NEW_FINDINGS,
  runHeadlessThreadsAction,
  runHeadlessUiAction,
  runHitlAction,
  runHeadlessInterruptAction,
  runUseInterruptAction,
  runMcpAppsAction,
  runNewFindingAction,
  runSharedStateAction,
  runThreadsDrawerAction,
} from './new-pages.actions';
import { runWebmcpDevtoolsAction } from './webmcp-devtools';

/** Keys are page ids from `config/pages.config.ts`. Doctor flags any orphans. */
export const ACTION_MAP: Record<string, PageActionHandler> = {
  quickstart: runVueQuickstartAction,
  'frontend-tools': runVueFrontendToolsAction,
  'headless-ui': runHeadlessUiAction,
  hitl: runHitlAction,
  'use-interrupt': runUseInterruptAction,
  'headless-interrupts': runHeadlessInterruptAction,
  'shared-state': runSharedStateAction,
  webmcp: runWebmcpDevtoolsAction, // Chrome DevTools' WebMCP pane lists and runs searchOrders; no chat message
  // Threads pages with the Intelligence key (2026-11-10).
  'mcp-apps': runMcpAppsAction,
  'threads-drawer': runThreadsDrawerAction,
  'headless-threads': runHeadlessThreadsAction,
  ...Object.fromEntries(Object.keys(NEW_FINDINGS).map((id) => [id, runNewFindingAction])),
};

export async function executePageAction(
  page: Page,
  config: PageRecordConfig,
  rootPath: string,
  ctx: ActionContext,
): Promise<void> {
  // Vite serves modules lazily, so markup can be on screen before anything is wired to it.
  // The headless page has its own <input aria-label="Message">, not the chat textarea: without this
  // the ready check waited its full 30 s on camera (review 2026-11-23).
  const inputSelector = config.id === 'headless-ui' ? 'input[aria-label="Message"]' : undefined;
  await waitForPageReady(page, { label: config.id, ...(inputSelector ? { inputSelector } : {}) });

  const handler = ACTION_MAP[config.id] ?? runStandardAction;
  await handler(page, config, rootPath, ctx);
}

/* Copyright (c) 2021-2022 SnailDOS */

// Which tabs may be put to sleep. Kept apart from Electron so it can be tested.

export const SLEEP_DEFAULTS = {
  // Nothing sleeps until more than this many tabs are open.
  minTabs: 10,
  // How long a tab must go unviewed.
  afterMs: 15 * 60 * 1000,
  checkEveryMs: 60 * 1000,
};

export interface ITabState {
  url: string;
  selected: boolean;
  asleep: boolean;
  pinned: boolean;
  loading: boolean;
  playing: boolean;
  devTools: boolean;
  typed: boolean;
  lastActive: number;
}

export const mayTabSleep = (
  tab: ITabState,
  now: number,
  afterMs: number,
): boolean =>
  /^https?:/.test(tab.url) &&
  !tab.selected &&
  !tab.asleep &&
  !tab.pinned &&
  !tab.loading &&
  !tab.playing &&
  !tab.devTools &&
  !tab.typed &&
  now - tab.lastActive >= afterMs;

// Run in each frame. True if anything on the page would be lost by reloading.
export const HAS_UNSAVED_INPUT = `(() => {
  if (window.onbeforeunload) return true;

  const ignored = ['hidden', 'submit', 'button', 'reset', 'image'];
  const changed = [...document.querySelectorAll('input, textarea')].some((x) => {
    if (ignored.includes(x.type)) return false;
    if (x.type === 'checkbox' || x.type === 'radio') {
      return x.checked !== x.defaultChecked;
    }
    return x.value !== x.defaultValue;
  });

  return changed || !!document.activeElement?.isContentEditable;
})()`;

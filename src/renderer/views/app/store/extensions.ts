/* Copyright (c) 2021-2022 SnailDOS */

/* eslint @typescript-eslint/camelcase: 0 */

import { action, makeObservable, observable } from 'mobx';
import { join } from 'path';

import { IBrowserAction } from '../models';
import { promises } from 'fs';
import { ipcRenderer } from 'electron';
import store from '.';
import { extensionMainChannel } from '~/common/rpc/extensions';
import { ICON_EXTENSIONS } from '~/renderer/constants/icons';

export class ExtensionsStore {
  public browserActions: IBrowserAction[] = [];

  public defaultBrowserActions: IBrowserAction[] = [];

  public currentlyToggledPopup = '';

  public constructor() {
    makeObservable(this, {
      browserActions: observable,
      defaultBrowserActions: observable,
      currentlyToggledPopup: observable,
      uninstallExtension: action,
    });

    this.load();

    ipcRenderer.on('load-browserAction', async (e, extension) => {
      await this.loadExtension(extension);
    });
  }

  public addBrowserActionToTab(tabId: number, browserAction: IBrowserAction) {
    const tabBrowserAction: IBrowserAction = Object.assign(
      Object.create(Object.getPrototypeOf(browserAction)),
      browserAction,
    );
    tabBrowserAction.tabId = tabId;
    this.browserActions.push(tabBrowserAction);
  }

  public async loadExtension(extension: Electron.Extension) {
    if (this.defaultBrowserActions.find((x) => x.extensionId === extension.id))
      return;

    const { manifest } = extension;
    const isV3 = manifest.manifest_version === 3;
    const action = isV3 ? manifest.action : manifest.browser_action;

    if (!action) return;

    const icon = await this.loadIcon(
      extension.path,
      action.default_icon || manifest.icons,
    );

    if (this.defaultBrowserActions.find((x) => x.extensionId === extension.id))
      return;

    const browserAction = new IBrowserAction({
      extensionId: extension.id,
      icon,
      title: action.default_title || extension.name,
      popup: action.default_popup,
      preview: isV3,
    });

    this.defaultBrowserActions.push(browserAction);

    for (const tab of store.tabs.list) {
      this.addBrowserActionToTab(tab.id, browserAction);
    }
  }

  // Icons are optional, either a single path or a map of size to path.
  private async loadIcon(
    extensionPath: string,
    icons: string | Record<string, string>,
  ): Promise<string> {
    const file = typeof icons === 'object' ? Object.values(icons).pop() : icons;

    if (!file) return ICON_EXTENSIONS;

    try {
      const data = await promises.readFile(join(extensionPath, file));
      return window.URL.createObjectURL(new Blob([data]));
    } catch (e) {
      console.error(e);
      return ICON_EXTENSIONS;
    }
  }

  public async load() {
    if (!process.env.ENABLE_EXTENSIONS) return;

    const extensions: Electron.Extension[] =
      await ipcRenderer.invoke('get-extensions');

    await Promise.all(extensions.map((x) => this.loadExtension(x)));
  }

  uninstallExtension(id: string) {
    this.browserActions = this.browserActions.filter(
      (x) => x.extensionId !== id,
    );
    this.defaultBrowserActions = this.defaultBrowserActions.filter(
      (x) => x.extensionId !== id,
    );

    extensionMainChannel.getInvoker().uninstall(id);
  }
}

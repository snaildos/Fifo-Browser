/* Copyright (c) 2021-2022 SnailDOS */

import { observable, computed, makeObservable } from 'mobx';
import { ISettings, IFavicon, ITheme, IBookmark } from '~/interfaces';
import { getTheme } from '~/utils/themes';
import { PreloadDatabase } from '~/preloads/models/database';
import { ipcRenderer } from 'electron';
import * as React from 'react';
import { Textfield } from '~/renderer/components/Textfield';

export class Store {
  public constructor() {
    makeObservable(this, {
      settings: observable,
      list: observable,
      menuLeft: observable,
      menuTop: observable,
      menuVisible: observable,
      changelog: observable,
      searched: observable,
      selectedItems: observable,
      favicons: observable,
      currentFolder: observable,
      theme: computed,
    });
  }

  public faviconsDb = new PreloadDatabase<IFavicon>('favicons');

  public nameInputRef = React.createRef<Textfield>();

  public urlInputRef = React.createRef<Textfield>();

  public settings: ISettings = { ...(window as any).settings };

  public list: IBookmark[] = [];

  public menuLeft = 0;

  public menuTop = 0;

  public menuVisible = false;

  public changelog = '';

  public searched = '';

  public selectedItems: string[] = [];

  public favicons: Map<string, string> = new Map();

  public currentFolder: string = null;

  public get theme(): ITheme {
    return getTheme(this.settings.theme);
  }

  public async load() {
    const items: IBookmark[] = await ipcRenderer.invoke('bookmarks-get');
    this.list = items.map((x) => ({ ...x }));
    this.currentFolder = this.list.find((x) => x.static === 'main')._id;
  }

  public async loadFavicons() {
    (await this.faviconsDb.get({})).forEach((favicon) => {
      const { data } = favicon;

      if (this.favicons.get(favicon.url) == null) {
        this.favicons.set(favicon.url, data);
      }
    });
  }

  public async save() {
    try {
      ipcRenderer.send('save-settings', {
        settings: JSON.stringify(this.settings),
      });
    } catch (e) {
      console.error(e);
    }
  }
}

export default new Store();

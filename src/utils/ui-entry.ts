/* Copyright (c) 2021-2022 SnailDOS */

import { createRoot } from 'react-dom/client';
import * as React from 'react';

import { configureUI } from '~/common/renderer-config';
import { ipcRenderer } from 'electron';

export const renderUI = (Component: any) => {
  ipcRenderer.setMaxListeners(0);
  configureUI();

  createRoot(document.getElementById('app')).render(
    React.createElement(Component),
  );
};

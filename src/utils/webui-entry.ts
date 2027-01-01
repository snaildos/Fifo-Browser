/* Copyright (c) 2021-2022 SnailDOS */

import { createRoot } from 'react-dom/client';
import * as React from 'react';
import { injectFonts } from '~/renderer/mixins';
import { configureUI } from '~/common/renderer-config';

export const renderWebUI = (Component: any) => {
  injectFonts();
  configureUI();

  createRoot(document.getElementById('app')).render(
    React.createElement(Component),
  );
};

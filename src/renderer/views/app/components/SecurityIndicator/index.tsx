/* Copyright (c) 2021-2022 SnailDOS */

import * as React from 'react';
import { observer } from 'mobx-react-lite';

import store from '../../store';
import { Container, Label } from './style';

const LOCK_PATH =
  'M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0z';
const WARNING_PATH = 'M1 21h22L12 2zm12-3h-2v-2h2zm0-4h-2v-4h2z';

const getOrigin = (url: string) => {
  try {
    return new URL(url).origin;
  } catch (e) {
    return '';
  }
};

const Icon = ({ path }: { path: string }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d={path} />
  </svg>
);

export const SecurityIndicator = observer(() => {
  const tab = store.tabs.selectedTab;
  const security = tab?.security;

  if (
    !security ||
    security.state === 'none' ||
    // Hidden while typing, and while the address is moving to another site.
    store.addressbarFocused ||
    getOrigin(security.url) !== getOrigin(tab.url)
  ) {
    return null;
  }

  const secure = security.state === 'secure';

  return (
    <Container
      secure={secure}
      title={
        secure
          ? 'Connection is secure'
          : 'Connection is not secure. Do not enter passwords or card details on this site.'
      }
    >
      <Icon path={secure ? LOCK_PATH : WARNING_PATH} />
      {!secure && <Label>Not secure</Label>}
    </Container>
  );
});

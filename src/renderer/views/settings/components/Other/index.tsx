/* Copyright (c) 2021-2022 SnailDOS */

import * as React from 'react';

import { Switch } from '~/renderer/components/Switch';
import { Title, Row, Control, Header, SecondaryText } from '../App/style';
import store from '../../store';
import { onSwitchChange } from '../../utils';
import { ipcRenderer } from 'electron';
import { observer } from 'mobx-react-lite';
import { NormalButton } from '../App';

const TogglehttpsEnforce = observer(() => {
  const { httpsEnforce } = store.settings;

  return (
    <Row onClick={onSwitchChange('httpsEnforce')}>
      <Title>Show search and site suggestions</Title>
      <Control>
        <Switch value={httpsEnforce} />
      </Control>
    </Row>
  );
});

const ToggleSleepInactiveTabs = observer(() => {
  const { sleepInactiveTabs } = store.settings;

  return (
    <Row onClick={onSwitchChange('sleepInactiveTabs')}>
      <div>
        <Title>Sleep inactive tabs</Title>
        <SecondaryText>
          Saves memory when many tabs are open. A sleeping tab reloads when you
          return to it.
        </SecondaryText>
      </div>
      <Control>
        <Switch value={sleepInactiveTabs} />
      </Control>
    </Row>
  );
});

export const Other = () => {
  return (
    <>
      <Header>Other Settings</Header>
      <Title>
        Here, you can view all other settings that are not sorted into
        categories.
      </Title>
      <TogglehttpsEnforce />
      <ToggleSleepInactiveTabs />
      <httpsEnforce />
    </>
  );
};

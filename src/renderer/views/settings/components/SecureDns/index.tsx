/* Copyright (c) 2021-2022 SnailDOS */

import * as React from 'react';
import { observer } from 'mobx-react-lite';
import { ipcRenderer } from 'electron';

import { Dropdown } from '~/renderer/components/Dropdown';
import { Textfield } from '~/renderer/components/Textfield';
import { Button } from '~/renderer/components/Button';
import { Title, Row, Control, Header, SecondaryText } from '../App/style';
import store from '../../store';
import {
  isDohAddress,
  ISecureDnsStatus,
  SecureDnsMode,
  SecureDnsState,
} from '~/utils/secure-dns';
import { Dot } from './style';

const LABELS: { [key in SecureDnsState | 'checking']: [string, string] } = {
  checking: ['Checking…', 'Making a test lookup.'],
  active: ['Active', 'A test lookup was sent encrypted.'],
  inactive: ['Not active', 'A test lookup was sent unencrypted.'],
  failed: [
    'Not working',
    'The test lookup failed. Check your connection, or choose another provider.',
  ],
  unknown: ['Unknown', 'Fifo could not check.'],
};

const Status = observer(() => {
  const { secureDnsMode, secureDnsCustomUrl } = store.settings;
  const [state, setState] = React.useState<SecureDnsState | 'checking'>(
    'checking',
  );
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let current = true;
    setState('checking');

    // Gives a changed setting time to be saved and applied.
    const timeout = setTimeout(async () => {
      const status: ISecureDnsStatus =
        await ipcRenderer.invoke('secure-dns-status');
      if (current) setState(status.state);
    }, 1000);

    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [secureDnsMode, secureDnsCustomUrl, attempt]);

  const [label, detail] = LABELS[state];

  return (
    <Row>
      <Dot state={state} />
      <div>
        <Title id="secure-dns-state">{label}</Title>
        <SecondaryText>{detail}</SecondaryText>
      </div>
      <Control>
        <Button onClick={() => setAttempt(attempt + 1)}>Check again</Button>
      </Control>
    </Row>
  );
});

const onModeChange = (value: SecureDnsMode) => {
  store.settings.secureDnsMode = value;
  store.save();
};

const CustomAddress = observer(() => {
  const ref = React.useRef<Textfield>(null);
  const [invalid, setInvalid] = React.useState(false);

  React.useEffect(() => {
    ref.current.value = store.settings.secureDnsCustomUrl;
  }, []);

  const save = () => {
    const address = ref.current.value.trim();
    setInvalid(!isDohAddress(address));
    if (!isDohAddress(address)) return;

    store.settings.secureDnsCustomUrl = address;
    store.save();
  };

  return (
    <>
      <Row>
        <Textfield
          ref={ref}
          width={400}
          dark={store.theme['pages.lightForeground']}
          label="DNS-over-HTTPS address"
        />
        <Control>
          <Button onClick={save}>Save</Button>
        </Control>
      </Row>
      {(invalid || !store.settings.secureDnsCustomUrl) && (
        <SecondaryText>
          Enter an address beginning with https://, such as
          https://dns.example.com/dns-query. Until then, Automatic is used.
        </SecondaryText>
      )}
    </>
  );
});

export const SecureDns = observer(() => {
  const { secureDnsMode } = store.settings;

  return (
    <>
      <Header>Secure DNS</Header>
      <SecondaryText>
        Encrypts the lookups that turn website names into addresses
        (DNS-over-HTTPS), so your network cannot easily read or change them.
      </SecondaryText>
      <Status />
      <Row>
        <Title>Provider</Title>
        <Control>
          <Dropdown defaultValue={secureDnsMode} onChange={onModeChange}>
            <Dropdown.Item value="automatic">Automatic</Dropdown.Item>
            <Dropdown.Item value="cloudflare">Cloudflare</Dropdown.Item>
            <Dropdown.Item value="google">Google</Dropdown.Item>
            <Dropdown.Item value="quad9">Quad9</Dropdown.Item>
            <Dropdown.Item value="custom">Custom</Dropdown.Item>
            <Dropdown.Item value="off">Off</Dropdown.Item>
          </Dropdown>
        </Control>
      </Row>
      {secureDnsMode === 'custom' && <CustomAddress />}
      <SecondaryText>
        Automatic encrypts only if your current DNS provider supports it. A
        named or custom provider never falls back to unencrypted lookups, so
        sites will not load if it cannot be reached, which can happen on work or
        school networks.
      </SecondaryText>
    </>
  );
});

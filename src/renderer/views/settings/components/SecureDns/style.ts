/* Copyright (c) 2021-2022 SnailDOS */

import styled from 'styled-components';

const COLORS: { [key: string]: string } = {
  active: '#43a047',
  inactive: '#9e9e9e',
  failed: '#e53935',
  unknown: '#fb8c00',
  checking: '#fb8c00',
};

export const Dot = styled.div<{ state: string }>`
  width: 12px;
  height: 12px;
  margin-right: 12px;
  border-radius: 50%;
  flex-shrink: 0;
  background-color: ${({ state }) => COLORS[state]};
`;

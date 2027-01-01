/* Copyright (c) 2021-2022 SnailDOS */

import styled, { css } from 'styled-components';

export const Container = styled.div<{ secure: boolean }>`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  margin: 0 6px 0 2px;
  -webkit-app-region: no-drag;

  ${({ secure }: { secure: boolean }) => css`
    color: ${secure ? 'inherit' : '#e5534b'};
    opacity: ${secure ? 0.7 : 1};
  `};
`;

export const Label = styled.div`
  margin-left: 4px;
  font-size: 12px;
  white-space: nowrap;
`;

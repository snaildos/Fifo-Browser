/* Copyright (c) 2021-2022 SnailDOS */

import { useState, useEffect } from 'react';
import * as React from 'react';
import { observer } from 'mobx-react-lite';
import store from '../../store';
import { ThemeProvider } from 'styled-components';
import {
  Wrapper,
  Content,
  IconItem,
  Menu,
  Image,
  RightBar,
  StyledForecast,
  StyledTime,
} from './style';
import { TopSites } from '../TopSites';
import { News } from '../News';
import { Preferences } from '../Preferences';
import {
  ICON_TUNE,
  ICON_SETTINGS,
  ICON_HISTORY,
  ICON_BOOKMARKS,
  ICON_EXTENSIONS,
} from '~/renderer/constants/icons';
import { WebUIStyle } from '~/renderer/mixins/default-styles';
import {
  useQuery,
  QueryClientProvider,
  QueryClient,
} from '@tanstack/react-query';
import { getWebUIURL } from '~/common/webui';

const queryClient = new QueryClient();

window.addEventListener('mousedown', () => {
  store.dashboardSettingsVisible = false;
});

const onIconClick = (name: string) => () => {
  window.location.href = getWebUIURL(name);
};

const onTuneClick = () => {
  store.dashboardSettingsVisible = !store.dashboardSettingsVisible;
};

const onExtensionClick = () => {
  window.location.href =
    'https://chrome.google.com/webstore/category/extensions';
};

const Time = () => {
  const [dateState, setDateState] = useState(new Date());
  useEffect(() => {
    setInterval(() => setDateState(new Date()), 100);
  }, []);
  // const getDate = () => { setInterval(() => { return new Date().toLocaleTimeString([], { timeStyle: 'short' }) }, 100); }
  return (
    <StyledTime>
      <h1>
        {dateState.toLocaleTimeString([], {
          timeStyle: 'short',
        })}
      </h1>
    </StyledTime>
  );
};

// Weather codes as returned by wttr.in.
const getWeatherIcon = (code: string) => {
  if (code === '113') return '☀️';
  if (code === '116') return '⛅';
  if (['119', '122'].includes(code)) return '☁️';
  if (['143', '248', '260'].includes(code)) return '🌫️';
  if (['200', '386', '389', '392', '395'].includes(code)) return '⛈️';
  if (
    [
      '179',
      '227',
      '230',
      '323',
      '326',
      '329',
      '332',
      '335',
      '338',
      '368',
      '371',
    ].includes(code)
  ) {
    return '🌨️';
  }
  return '🌧️';
};

const Forecast = () => {
  const { data: forecast } = useQuery({
    queryKey: ['weather'],
    queryFn: async () => {
      if (store.isweather == false) {
        try {
          const res = await fetch('https://wttr.in/?format=j1');
          const data = await res.json();
          const { weatherCode, weatherDesc } = data.current_condition[0];
          return `${getWeatherIcon(weatherCode)} ${weatherDesc[0].value.trim()}`;
        } catch {
          return 'Failed to load weather :(';
        }
      } else {
        return 'Weather disabled';
      }
    },
  });

  return (
    <StyledForecast>
      {new Date().toLocaleDateString([], {
        month: 'long',
        day: '2-digit',
      })}
      {' - '}
      {forecast}
    </StyledForecast>
  );
};

export default observer(() => {
  if (store.settings.notnew != false) {
    window.location.replace(getWebUIURL('welcome'));
  } else {
    if (store.settings.changelog != '1.3.3') {
      window.location.replace(getWebUIURL('changelog'));
    }
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={{ ...store.theme }}>
        <div>
          <WebUIStyle />

          <Preferences />

          <Wrapper fullSize={store.fullSizeImage}>
            <Image src={store.imageVisible ? store.image : ''}></Image>
            <Content>
              <Time />
              {store.isweather == false && <Forecast />}
              {store.topSitesVisible && (
                <TopSites backgroundColor={''}></TopSites>
              )}
            </Content>

            <RightBar>
              <IconItem
                imageSet={store.imageVisible}
                title="Configure newtab page"
                icon={ICON_TUNE}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={onTuneClick}
              ></IconItem>
            </RightBar>
            {store.quickMenuVisible && (
              <Menu>
                <IconItem
                  imageSet={store.imageVisible}
                  title="Settings"
                  icon={ICON_SETTINGS}
                  onClick={onIconClick('settings')}
                ></IconItem>
                <IconItem
                  imageSet={store.imageVisible}
                  title="History"
                  icon={ICON_HISTORY}
                  onClick={onIconClick('history')}
                ></IconItem>
                <IconItem
                  imageSet={store.imageVisible}
                  title="Bookmarks"
                  icon={ICON_BOOKMARKS}
                  onClick={onIconClick('bookmarks')}
                ></IconItem>
                <IconItem
                  imageSet={store.imageVisible}
                  title="Extensions"
                  icon={ICON_EXTENSIONS}
                  onClick={onExtensionClick}
                ></IconItem>
                {/*
              <IconItem
                imageSet={store.imageVisible}
                title="Downloads"
                icon={ICON_DOWNLOAD}
                onClick={onIconClick('downloads')}
              ></IconItem> */}
              </Menu>
            )}
          </Wrapper>
          {store.newsBehavior !== 'hidden' && <News></News>}
        </div>
      </ThemeProvider>
    </QueryClientProvider>
  );
});

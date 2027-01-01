/* Copyright (c) 2021-2022 SnailDOS */

import * as React from 'react';
import { observer } from 'mobx-react-lite';

import {
  StyledNewsItem,
  Img,
  Info,
  Title,
  Footer,
  Source,
  Fill,
  Description,
} from './style';
import { INewsItem } from '~/interfaces/news-item';

// Returns an empty string if the feed has no usable date.
const formatDate = (value: string) => {
  const date = new Date(value);
  if (!value || isNaN(date.getTime())) return '';

  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const NewsItem = observer(({ item }: { item: INewsItem }) => {
  // eslint-disable-next-line prefer-const
  let [img, setImg] = React.useState('');

  const image = new Image();
  const src = item.urlToImage;
  const date = formatDate(item.publishedAt);

  image.onload = () => {
    setImg(src);
  };
  image.src = src;

  if (image.complete) {
    img = src;
  }

  return (
    <StyledNewsItem href={item.url}>
      <Img src={img}></Img>
      <Info>
        <Title>{item.title}</Title>
        <Description>{item.description}</Description>
        <Fill />
        <Footer>
          <Source>
            {item.source.name}
            {date && ` · ${date}`}
          </Source>
        </Footer>
      </Info>
    </StyledNewsItem>
  );
});

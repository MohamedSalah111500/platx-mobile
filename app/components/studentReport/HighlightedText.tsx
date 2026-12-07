import React from 'react';
import { Text, type TextStyle } from 'react-native';

const FIGURE = /([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?\s*(?:%|٪|بالمئة|بالمائة|في المئة|في المائة|percent)?)/g;
const STARTS_WITH_DIGIT = /^[0-9٠-٩]/;

interface Props {
  text: string;
  style: TextStyle;
  figureStyle: TextStyle;
}

export function HighlightedText({ text, style, figureStyle }: Props) {
  return (
    <Text style={style}>
      {text
        .split(FIGURE)
        .filter((part) => part.length)
        .map((part, index) =>
          STARTS_WITH_DIGIT.test(part) ? (
            <Text key={index} style={figureStyle}>
              {part}
            </Text>
          ) : (
            part
          )
        )}
    </Text>
  );
}

export default HighlightedText;

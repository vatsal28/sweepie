import React from 'react';
import { nativeLabel } from '../core/labels';

export const isWindows = (): boolean => window.sweepie.platform === 'win32';

export const buttonLabel = (label: string): string => nativeLabel(label, isWindows());

/** Lists the main button last. Windows puts it first. */
export const AnswerButtons: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>{isWindows() ? React.Children.toArray(children).reverse() : children}</>
);

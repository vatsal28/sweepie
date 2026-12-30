import React from 'react';
import windowIcon from './assets/window-icon.png';

/** Our own title bar on Windows. The system draws its buttons over the right-hand end. */
export const WindowsFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="windows-frame">
    <header className="title-bar">
      <img src={windowIcon} alt="" />
      Sweepie
    </header>
    {children}
  </div>
);

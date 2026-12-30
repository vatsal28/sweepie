import React from 'react';
import ReactDOM from 'react-dom/client';
import { OverlayStage } from './overlay/OverlayStage';
import { PanelApp } from './panel/PanelApp';
import { isWindows } from './platform';
import { followSystemLook } from './systemLook';
import { WindowsFrame } from './WindowsFrame';
import './styles/base.css';
import './styles/panel.css';
import './styles/welcome.css';
import './styles/overlay.css';
import './styles/windows.css';

const isOverlay = window.location.hash.startsWith('#/overlay');
document.documentElement.classList.add(isOverlay ? 'overlay-mode' : 'panel-mode');
followSystemLook();

const panel = isWindows() ? (
  <WindowsFrame>
    <PanelApp />
  </WindowsFrame>
) : (
  <PanelApp />
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isOverlay ? <OverlayStage /> : panel}</React.StrictMode>
);

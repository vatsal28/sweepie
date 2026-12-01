import React from 'react';
import ReactDOM from 'react-dom/client';
import { OverlayStage } from './overlay/OverlayStage';
import { PanelApp } from './panel/PanelApp';
import './global.css';

const hash = window.location.hash || '#/panel';
const isOverlay = hash.startsWith('#/overlay');

if (isOverlay) {
  document.documentElement.classList.add('overlay-mode');
  document.body.classList.add('overlay-mode');
} else {
  document.body.classList.add('panel-mode');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isOverlay ? <OverlayStage /> : <PanelApp />}
  </React.StrictMode>
);

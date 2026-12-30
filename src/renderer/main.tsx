import React from 'react';
import ReactDOM from 'react-dom/client';
import { OverlayStage } from './overlay/OverlayStage';
import { PanelApp } from './panel/PanelApp';
import { followSystemLook } from './systemLook';
import './styles/base.css';
import './styles/panel.css';
import './styles/welcome.css';
import './styles/overlay.css';

const isOverlay = window.location.hash.startsWith('#/overlay');
document.documentElement.classList.add(isOverlay ? 'overlay-mode' : 'panel-mode');
followSystemLook();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isOverlay ? <OverlayStage /> : <PanelApp />}</React.StrictMode>
);

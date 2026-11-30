import '@fontsource-variable/manrope';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initThemeOnStartup } from './lib/theme.js';
import App from './App.jsx';
import './index.css';

initThemeOnStartup();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

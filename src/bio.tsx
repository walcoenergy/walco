import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import BioApp from './BioApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BioApp />
  </StrictMode>
);

import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import BioApp from './BioApp';

export function renderMain(): string {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

export function renderBio(): string {
  return renderToString(
    <StrictMode>
      <BioApp />
    </StrictMode>
  );
}

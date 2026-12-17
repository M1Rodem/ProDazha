import React from 'react';
import ReactDOM from 'react-dom/client';
import CalcApp from './CalcApp';
import '../app/styles/index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CalcApp />
  </React.StrictMode>,
);

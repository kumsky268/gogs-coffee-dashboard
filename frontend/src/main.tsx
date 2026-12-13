import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { QrWelcomePage } from './components/QrWelcomePage';
import './index.css';

const pathname = window.location.pathname.replace(/\/+$/, '');
const isQrWelcomeRoute = pathname === '/qr';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isQrWelcomeRoute ? <QrWelcomePage /> : <App />}
  </React.StrictMode>
);

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './admin/AdminApp';
import TvApp from './tv/TvApp';

const isAdmin =
  window.location.hash === '#admin' ||
  window.location.hash.startsWith('#admin') ||
  window.location.pathname.endsWith('/admin.html');

const isTizenTv = import.meta.env.VITE_PLATFORM === 'tizen' && !isAdmin;
const tree = isAdmin ? <AdminApp /> : <TvApp />;

createRoot(document.getElementById('root')!).render(
  isTizenTv ? tree : <StrictMode>{tree}</StrictMode>,
);
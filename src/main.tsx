import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './admin/AdminApp';
import { AppErrorBoundary } from './AppErrorBoundary';
import { initFirebase, initFirebaseAnalytics } from './lib/firebase';
import TvApp from './tv/TvApp';

initFirebase();
void initFirebaseAnalytics();

const isAdmin =
  window.location.hash === '#admin' ||
  window.location.hash.startsWith('#admin') ||
  window.location.pathname.endsWith('/admin.html');

const isTizenTv = import.meta.env.VITE_PLATFORM === 'tizen' && !isAdmin;
const tree = isAdmin ? <AdminApp /> : <TvApp />;

const wrapped = (
  <AppErrorBoundary>{isTizenTv ? tree : <StrictMode>{tree}</StrictMode>}</AppErrorBoundary>
);

createRoot(document.getElementById('root')!).render(wrapped);
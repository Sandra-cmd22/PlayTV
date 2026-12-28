import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './admin/AdminApp';
import { AppErrorBoundary } from './AppErrorBoundary';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { initFirebase, initFirebaseAnalytics } from './lib/firebase';
import TvApp from './tv/TvApp';

initFirebase();
void initFirebaseAnalytics();

const isAdmin =
  window.location.hash === '#admin' ||
  window.location.hash.startsWith('#admin') ||
  window.location.pathname.endsWith('/admin.html');

const tree = isAdmin ? <AdminApp /> : <TvApp />;

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <StrictMode>
      <PwaUpdateBanner />
      {tree}
    </StrictMode>
  </AppErrorBoundary>,
);
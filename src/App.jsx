import { useLayoutEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import WorkshopPage from './pages/WorkshopPage';
import NotFoundPage from './pages/NotFoundPage';

function BodyClass() {
  const location = useLocation();

  useLayoutEffect(() => {
    const path = location.pathname;
    const home = path === '/' || path === '/index.html';
    const workshop = path.startsWith('/workshop');
    document.body.classList.toggle('page-home', home);
    document.body.classList.toggle('page-workshop', workshop);
    if (!home) document.body.classList.remove('is-grid');
  }, [location.pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <BodyClass />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/workshop/:id" element={<WorkshopPage />} />
        {/* Old static URL, still shared in links: /workshop.html?id=130 */}
        <Route path="/workshop.html" element={<WorkshopPage />} />
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}

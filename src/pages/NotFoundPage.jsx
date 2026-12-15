import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { markIntroSeen } from '../store/uiSlice';
import Background from '../components/Background';

export default function NotFoundPage() {
  const dispatch = useDispatch();
  useEffect(() => {
    document.title = 'Page not found | NOVERSE';
  }, []);

  return (
    <>
      <Background />
      <main className="ws-main" style={{ minHeight: '80vh', display: 'grid', placeItems: 'center' }}>
        <div className="state-center">
          <div style={{ fontSize: 42 }}>⛓️</div>
          <h2>Page not found</h2>
          <p>The chain doesn’t lead here. Head back to the workshop board.</p>
          <Link className="back-link" to="/" onClick={() => dispatch(markIntroSeen())}>← Back to workshops</Link>
        </div>
      </main>
    </>
  );
}

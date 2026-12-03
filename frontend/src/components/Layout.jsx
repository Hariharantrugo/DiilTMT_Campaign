import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const links = [
  { to: '/', label: 'Dashboard', end: true, icon: '◈' },
  { to: '/customers', label: 'Customers', icon: '◎' },
  { to: '/campaigns/payment', label: 'Payment Campaign', icon: '₹' },
  { to: '/campaigns/live-price', label: 'Live Price', icon: '↗' },
  { to: '/campaigns/custom', label: 'Custom Message', icon: '✎' },
  { to: '/campaigns/history', label: 'Campaign History', icon: '☰' },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleSignOut = () => {
    setMenuOpen(false);
    signOut();
    navigate('/signin');
  };

  return (
    <div className={`app-shell${menuOpen ? ' nav-open' : ''}`}>
      <header className="mobile-bar">
        <button
          type="button"
          className="menu-toggle"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="app-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <p className="brand-mark mobile-brand">DIIL TMT</p>
      </header>
      <button
        type="button"
        className="nav-backdrop"
        aria-label="Close menu"
        tabIndex={menuOpen ? 0 : -1}
        onClick={() => setMenuOpen(false)}
      />
      <aside className="sidebar" id="app-menu">
        <div className="brand-block">
          <p className="brand-mark">DIIL TMT</p>
          <p className="brand-sub">WhatsApp Campaign · Hyderabad</p>
        </div>
        <nav className="side-nav">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              onClick={() => setMenuOpen(false)}
            >
              <span className="nav-icon" aria-hidden="true">
                {link.icon}
              </span>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="side-footer">
          <p className="user-chip">{user?.name || 'Admin'}</p>
          <button type="button" className="ghost-btn" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main-panel">
        <Outlet />
      </main>
    </div>
  );
}

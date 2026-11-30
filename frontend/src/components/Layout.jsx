import { NavLink, Outlet, useNavigate } from 'react-router-dom';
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

  const handleSignOut = () => {
    signOut();
    navigate('/signin');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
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

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

function formatINR(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/stats')
      .then((res) => setStats(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load dashboard'));
  }, []);

  if (error) return <p className="form-error">{error}</p>;
  if (!stats) return <p className="muted">Loading dashboard…</p>;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Diil TMT · Hyderabad</p>
          <h1>Campaign dashboard</h1>
          <p className="lede">
            Track customers, outstanding amounts, and WhatsApp campaign delivery.
          </p>
        </div>
        <div className="header-actions">
          <Link className="primary-btn" to="/campaigns/payment">
            Send payment reminder
          </Link>
          <Link className="secondary-btn" to="/campaigns/live-price">
            Share live price
          </Link>
        </div>
      </header>

      <section className="stat-grid">
        <article className="stat">
          <p>Customers</p>
          <strong>{stats.customers}</strong>
        </article>
        <article className="stat">
          <p>Total outstanding</p>
          <strong>{formatINR(stats.totalOutstanding)}</strong>
        </article>
        <article className="stat">
          <p>Campaigns</p>
          <strong>{stats.campaigns}</strong>
        </article>
        <article className="stat">
          <p>Messages sent</p>
          <strong>{stats.messagesSent}</strong>
        </article>
      </section>

      <section className="panel">
        <h3>Recent campaigns</h3>
        {stats.recentCampaigns?.length ? (
          <ul className="recent-list">
            {stats.recentCampaigns.map((c) => (
              <li key={c._id}>
                <div>
                  <strong>{c.title}</strong>
                  <p>
                    {c.type.replace('_', ' ')} · sent {c.sentCount} · failed{' '}
                    {c.failedCount}
                  </p>
                </div>
                <span className={`badge ${c.status}`}>{c.status}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No campaigns yet. Import customers and send your first message.</p>
        )}
      </section>
    </div>
  );
}

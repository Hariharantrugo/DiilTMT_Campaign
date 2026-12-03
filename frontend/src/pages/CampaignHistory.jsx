import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import Pagination, { usePagination } from '../components/Pagination';

function ViewIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export default function CampaignHistory() {
  const [campaigns, setCampaigns] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(
      (c) =>
        c.title?.toLowerCase().includes(q) ||
        c.type?.toLowerCase().includes(q) ||
        c.status?.toLowerCase().includes(q),
    );
  }, [campaigns, search]);

  const { page, pageSize, total, pagedItems, setPage, setPageSize } =
    usePagination(filteredCampaigns, 5);
  const resultItems = selected?.results || [];
  const resultPagination = usePagination(resultItems, 5);

  useEffect(() => {
    api
      .get('/campaigns')
      .then((res) => setCampaigns(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load campaigns'));
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, setPage]);

  const openDetails = async (id) => {
    try {
      const { data } = await api.get(`/campaigns/${id}`);
      setSelected(data);
      resultPagination.setPage(1);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load campaign details');
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Delivery log</p>
          <h1>Campaign history</h1>
          <p className="lede">Review past WhatsApp campaigns and per-customer send status.</p>
        </div>
        <Link className="secondary-btn" to="/campaigns/payment">
          New campaign
        </Link>
      </header>

      {error && <p className="form-error">{error}</p>}

      <section className="split-panels">
        <div className="panel">
          <div className="panel-toolbar">
            <h3>All campaigns ({filteredCampaigns.length})</h3>
            <div className="toolbar-search">
              <input
                className="search-input"
                placeholder="Search title, type, status"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Sent</th>
                  <th>Failed</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedItems.map((c) => (
                  <tr
                    key={c._id}
                    className={selected?._id === c._id ? 'row-selected' : undefined}
                  >
                    <td>{c.title}</td>
                    <td>{c.type.replace('_', ' ')}</td>
                    <td>{c.sentCount}</td>
                    <td>{c.failedCount}</td>
                    <td>
                      <span className={`badge ${c.status}`}>{c.status}</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn edit-icon"
                          title="View details"
                          aria-label={`View ${c.title}`}
                          onClick={() => openDetails(c._id)}
                        >
                          <ViewIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredCampaigns.length && (
              <p className="muted">
                {campaigns.length ? 'No campaigns match your search.' : 'No campaigns yet.'}
              </p>
            )}
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>

        <div className="panel">
          <div className="panel-toolbar">
            <h3>Delivery result</h3>
          </div>
          {!selected ? (
            <p className="muted">Select a campaign to view messages and results.</p>
          ) : (
            <div className="detail-stack">
              <div className="detail-meta">
                <p>
                  <strong>{selected.title}</strong>
                </p>
                <p className="result-summary">
                  Status: <strong>{selected.status}</strong> · Sent{' '}
                  <strong>{selected.sentCount}</strong> · Failed{' '}
                  <strong>{selected.failedCount}</strong>
                </p>
                {selected.deliveryNote && (
                  <p className="hint">{selected.deliveryNote}</p>
                )}
                {selected.livePricePerMt != null && (
                  <p>Live price / MT: ₹{Number(selected.livePricePerMt).toLocaleString('en-IN')}</p>
                )}
                <p className="muted detail-template">{selected.messageTemplate}</p>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Number</th>
                      <th>Status</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultPagination.pagedItems.map((r, idx) => (
                      <tr key={`${r.whatsappNumber}-${idx}`}>
                        <td>{r.customerName}</td>
                        <td>{r.whatsappNumber}</td>
                        <td>
                          <span className={`badge ${r.success ? 'completed' : 'failed'}`}>
                            {r.success ? 'sent' : 'failed'}
                          </span>
                        </td>
                        <td className="detail-cell" title={r.success ? r.messageId : r.error}>
                          {r.success ? r.messageId || '—' : r.error || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!resultItems.length && <p className="muted">No delivery rows for this campaign.</p>}
              </div>
              <Pagination
                page={resultPagination.page}
                pageSize={resultPagination.pageSize}
                total={resultPagination.total}
                onPageChange={resultPagination.setPage}
                onPageSizeChange={resultPagination.setPageSize}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

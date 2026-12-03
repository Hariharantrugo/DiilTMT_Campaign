import { useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import ConfirmModal from '../components/ConfirmModal';
import Pagination, { usePagination } from '../components/Pagination';

const TYPE_META = {
  payment_reminder: {
    title: 'Payment reminder campaign',
    eyebrow: 'Outstanding collections',
    lede: 'Send personalized pending-payment WhatsApp messages to selected customers.',
    showPrice: false,
  },
  live_price: {
    title: 'Live price campaign',
    eyebrow: 'Market update',
    lede: 'Enter today’s Diil TMT price per MT and share it with customers on WhatsApp.',
    showPrice: true,
  },
  custom: {
    title: 'Custom message campaign',
    eyebrow: 'Free-form outreach',
    lede:
      'Uses Meta template diil_custom: Dear {{1}} + fixed thank-you line. Put name and your update after Dear (e.g. {customerName}, we are opening the New factory).',
    showPrice: false,
  },
};

export default function CampaignComposer({ type }) {
  const meta = TYPE_META[type];
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [templates, setTemplates] = useState(null);
  const [title, setTitle] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');
  const [livePricePerMt, setLivePricePerMt] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.whatsappNumber?.toLowerCase().includes(q) ||
        String(c.outstandingAmount ?? '').includes(q),
    );
  }, [customers, customerSearch]);

  const customerPagination = usePagination(filteredCustomers, 5);
  const resultItems = result?.results || [];
  const resultPagination = usePagination(resultItems, 5);

  useEffect(() => {
    setSelected([]);
    setCustomerSearch('');
    setPreview(null);
    setResult(null);
    setError('');
    setLivePricePerMt('');
    setConfirmSendOpen(false);

    Promise.all([api.get('/customers'), api.get('/campaigns/templates')])
      .then(([custRes, tplRes]) => {
        setCustomers(custRes.data);
        setTemplates(tplRes.data);
        setMessageTemplate(tplRes.data[type] || '');
        setTitle(
          type === 'payment_reminder'
            ? 'Payment Reminder'
            : type === 'live_price'
              ? 'Live Steel Price'
              : 'Custom Message',
        );
        customerPagination.setPage(1);
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load data'));
  }, [type]);

  useEffect(() => {
    customerPagination.setPage(1);
  }, [customerSearch, customerPagination.setPage]);

  const filteredIds = useMemo(
    () => filteredCustomers.map((c) => c._id),
    [filteredCustomers],
  );

  const allFilteredSelected = useMemo(
    () =>
      filteredIds.length > 0 && filteredIds.every((id) => selected.includes(id)),
    [filteredIds, selected],
  );

  const toggle = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const onToggleAll = () => {
    if (allFilteredSelected) {
      setSelected((prev) => prev.filter((id) => !filteredIds.includes(id)));
      return;
    }
    setSelected((prev) => [...new Set([...prev, ...filteredIds])]);
  };

  const onPreview = async () => {
    if (!selected.length) {
      setError('Select at least one customer to preview');
      return;
    }
    setError('');
    try {
      const { data } = await api.post('/campaigns/preview', {
        type,
        messageTemplate,
        customerId: selected[0],
        livePricePerMt: livePricePerMt ? Number(livePricePerMt) : undefined,
      });
      setPreview(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Preview failed');
    }
  };

  const onSend = (e) => {
    e.preventDefault();
    if (!selected.length) {
      setError('Select at least one customer');
      return;
    }
    if (type === 'live_price' && !livePricePerMt) {
      setError('Enter live price per MT');
      return;
    }
    setError('');
    setConfirmSendOpen(true);
  };

  const confirmSend = async () => {
    const customerIds = [...new Set(selected.filter(Boolean))];
    setConfirmSendOpen(false);
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const { data } = await api.post('/campaigns', {
        title,
        type,
        messageTemplate,
        customerIds,
        livePricePerMt: livePricePerMt ? Number(livePricePerMt) : undefined,
      });
      setResult(data);
      resultPagination.setPage(1);
      if (data.failedCount > 0) {
        setError(
          `Finished with ${data.sentCount} sent and ${data.failedCount} failed. Check delivery result below.`,
        );
      } else if ((data.results?.length || 0) !== customerIds.length) {
        setError(
          `Requested ${customerIds.length} customer(s) but processed ${data.results?.length || 0}. Check delivery result.`,
        );
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Campaign send failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{meta.eyebrow}</p>
          <h1>{meta.title}</h1>
          <p className="lede">{meta.lede}</p>
          {templates?.notices?.[type] && (
            <p className="hint">{templates.notices[type]}</p>
          )}
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      <form className="campaign-grid" onSubmit={onSend}>
        <section className="panel">
          <h3>Message</h3>
          <label>
            Campaign title
            <input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {meta.showPrice && (
            <label>
              Live price per MT (₹)
              <input
                type="number"
                min="0"
                required
                value={livePricePerMt}
                onChange={(e) => setLivePricePerMt(e.target.value)}
                placeholder="48500"
              />
            </label>
          )}
          <label>
            Message content
            <textarea
              required
              rows={6}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
            />
          </label>
          <p className="hint">
            Placeholders: {templates?.placeholders?.join(', ')}
          </p>
          <div className="btn-row">
            <button type="button" className="secondary-btn" onClick={onPreview}>
              Preview first selected
            </button>
            <button type="submit" className="primary-btn" disabled={loading}>
              {loading ? 'Sending…' : `Send to ${selected.length || 0} customer(s)`}
            </button>
          </div>
          {preview && (
            <div className="preview-box">
              <p className="eyebrow">Preview · {preview.customer.name}</p>
              <p>{preview.message}</p>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-toolbar">
            <h3>
              Select customers
              {selected.length > 0 ? ` (${selected.length})` : ''}
            </h3>
            <div className="toolbar-search">
              <input
                className="search-input"
                type="search"
                placeholder="Search name or number"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                aria-label="Search customers"
              />
              <button type="button" className="ghost-btn" onClick={onToggleAll}>
                {allFilteredSelected ? 'Clear all' : 'Select all'}
              </button>
            </div>
          </div>
          <div className="customer-checklist">
            {customerPagination.pagedItems.map((c) => (
              <label key={c._id} className="check-row">
                <input
                  type="checkbox"
                  checked={selected.includes(c._id)}
                  onChange={() => toggle(c._id)}
                />
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {c.whatsappNumber} · ₹
                    {Number(c.outstandingAmount || 0).toLocaleString('en-IN')}
                  </small>
                </span>
              </label>
            ))}
            {!customers.length && (
              <p className="muted">Add customers first from the Customers screen.</p>
            )}
            {customers.length > 0 && !filteredCustomers.length && (
              <p className="muted">No customers match your search.</p>
            )}
          </div>
          <Pagination
            page={customerPagination.page}
            pageSize={customerPagination.pageSize}
            total={customerPagination.total}
            onPageChange={customerPagination.setPage}
            onPageSizeChange={customerPagination.setPageSize}
          />
        </section>
      </form>

      {result && (
        <section className="panel result-panel">
          <h3>Delivery result</h3>
          <p>
            Status: <strong>{result.status}</strong> · Sent {result.sentCount} · Failed{' '}
            {result.failedCount}
          </p>
          {result.deliveryNote && <p className="hint">{result.deliveryNote}</p>}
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
                    <td>{r.success ? r.messageId : r.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={resultPagination.page}
            pageSize={resultPagination.pageSize}
            total={resultPagination.total}
            onPageChange={resultPagination.setPage}
            onPageSizeChange={resultPagination.setPageSize}
          />
        </section>
      )}

      <ConfirmModal
        open={confirmSendOpen}
        tone="primary"
        title="Send campaign?"
        message={`Send this campaign to ${selected.length} selected customer(s)?`}
        confirmLabel="Send now"
        cancelLabel="Cancel"
        onConfirm={confirmSend}
        onCancel={() => setConfirmSendOpen(false)}
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import api from '../api/client';
import ConfirmModal from '../components/ConfirmModal';
import Pagination, { usePagination } from '../components/Pagination';
import { DeleteIcon, EditIcon } from '../components/IconButtons';
import { MONTHS, displayDueDay, formatDueDay, parseDueDay } from '../utils/dueDay';

const emptyForm = {
  name: '',
  whatsappNumber: '',
  outstandingAmount: '',
  dueDay: '',
  dueMonth: '',
  notes: '',
};

function formatINR(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Show 10-digit local mobile in the form (strip leading 91 / 0). */
function toMobile10(value) {
  let digits = digitsOnly(value);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  return digits.slice(0, 10);
}

function isValidMobile10(value) {
  return /^[6-9]\d{9}$/.test(toMobile10(value));
}

function DueLabel({ value }) {
  const due = displayDueDay(value);
  if (!due) return value || '—';
  return (
    <span className="due-label">
      {due.day} {due.month}
    </span>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { page, pageSize, total, pagedItems, setPage, setPageSize } =
    usePagination(customers, 5);

  const load = async (q = search) => {
    const { data } = await api.get('/customers', { params: { search: q || undefined } });
    setCustomers(data);
    setPage(1);
  };

  useEffect(() => {
    load().catch((err) => setError(err.response?.data?.message || 'Failed to load customers'));
  }, []);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const mobile = toMobile10(form.whatsappNumber);
    if (!isValidMobile10(mobile)) {
      setError('WhatsApp number must be a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    const payload = {
      name: form.name,
      whatsappNumber: mobile,
      outstandingAmount: Number(form.outstandingAmount || 0),
      dueDay: formatDueDay(form.dueDay, form.dueMonth) || undefined,
      notes: form.notes || undefined,
    };
    try {
      if (editingId) {
        await api.patch(`/customers/${editingId}`, payload);
        setMessage('Customer updated');
      } else {
        await api.post('/customers', payload);
        setMessage('Customer added');
      }
      resetForm();
      await load();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (editingId ? 'Could not update customer' : 'Could not add customer'),
      );
    } finally {
      setLoading(false);
    }
  };

  const onEdit = (customer) => {
    const parsed = parseDueDay(customer.dueDay);
    setEditingId(customer._id);
    setForm({
      name: customer.name || '',
      whatsappNumber: toMobile10(customer.whatsappNumber),
      outstandingAmount:
        customer.outstandingAmount != null ? String(customer.outstandingAmount) : '',
      dueDay: parsed.day,
      dueMonth: parsed.month,
      notes: customer.notes || '',
    });
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onDelete = (customer) => {
    setDeleteTarget(customer);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget._id;
    setDeleteTarget(null);
    try {
      await api.delete(`/customers/${id}`);
      if (editingId === id) resetForm();
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete customer');
    }
  };

  const onCsvImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setMessage('');
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/customers/import/csv', body);
      const created = data.created ?? 0;
      const updated = data.updated ?? 0;
      const removed = data.removedDuplicates ?? 0;
      setMessage(
        `Import done: ${created} added, ${updated} updated` +
          (removed ? `, ${removed} duplicate(s) removed` : ''),
      );
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'CSV import failed');
    } finally {
      e.target.value = '';
    }
  };

  const downloadSampleCsv = () => {
    const csv = [
      'name,whatsappNumber,outstandingAmount,dueDay',
      'Sri Sai Constructions,9876543210,125000,15 March',
      'Hari Steels,9865006839,250000,5 December',
      'Senthil Tech,7045355241,1000001,10 December',
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'customers-sample.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Customer database</p>
          <h1>Customers</h1>
          <p className="lede">
            Add or import name, WhatsApp number, and outstanding amount for campaigns.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="ghost-btn" onClick={downloadSampleCsv}>
            Download sample CSV
          </button>
          <label className="secondary-btn file-btn">
            Import CSV
            <input type="file" accept=".csv,text/csv" hidden onChange={onCsvImport} />
          </label>
        </div>
      </header>

      {(message || error) && (
        <p className={error ? 'form-error' : 'form-success'}>{error || message}</p>
      )}

      <section className="split-panels">
        <form className="panel form-panel" onSubmit={onSubmit}>
          <h3>{editingId ? 'Edit customer' : 'Add customer'}</h3>
          <label>
            Name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Sri Sai Constructions"
            />
          </label>
          <label>
            WhatsApp number
            <input
              required
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              title="Enter a valid 10-digit mobile number"
              value={form.whatsappNumber}
              onChange={(e) =>
                setForm({ ...form, whatsappNumber: toMobile10(e.target.value) })
              }
              placeholder="9876543210"
            />
          </label>
          <label>
            Outstanding amount (₹)
            <input
              type="number"
              min="0"
              step="1"
              required
              value={form.outstandingAmount}
              onChange={(e) => setForm({ ...form, outstandingAmount: e.target.value })}
              placeholder="125000"
            />
          </label>
          <label>
            Due day
            <div className="due-day-picker">
              <select
                value={form.dueDay}
                onChange={(e) => setForm({ ...form, dueDay: e.target.value })}
                aria-label="Due day"
              >
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={form.dueMonth}
                onChange={(e) => setForm({ ...form, dueMonth: e.target.value })}
                aria-label="Due month"
              >
                <option value="">Month</option>
                {MONTHS.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <label>
            Notes
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional"
            />
          </label>
          <div className="btn-row">
            <button className="primary-btn" type="submit" disabled={loading}>
              {loading ? 'Saving…' : editingId ? 'Update customer' : 'Add customer'}
            </button>
            {editingId && (
              <button type="button" className="secondary-btn" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
          <p className="hint">
            CSV columns: name, whatsappNumber, outstandingAmount, dueDay
          </p>
        </form>

        <div className="panel">
          <div className="panel-toolbar">
            <h3>All customers ({customers.length})</h3>
            <div className="toolbar-search">
              <input
                className="search-input"
                placeholder="Search name or number"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') load();
                }}
              />
              <button type="button" className="ghost-btn" onClick={() => load()}>
                Search
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>WhatsApp</th>
                  <th>Outstanding</th>
                  <th>Due</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedItems.map((c) => (
                  <tr key={c._id}>
                    <td>{c.name}</td>
                    <td>{toMobile10(c.whatsappNumber) || c.whatsappNumber}</td>
                    <td>{formatINR(c.outstandingAmount)}</td>
                    <td>
                      <DueLabel value={c.dueDay} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn edit-icon"
                          title="Edit"
                          aria-label={`Edit ${c.name}`}
                          onClick={() => onEdit(c)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn delete-icon"
                          title="Delete"
                          aria-label={`Delete ${c.name}`}
                          onClick={() => onDelete(c)}
                        >
                          <DeleteIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!customers.length && <p className="muted">No customers yet.</p>}
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Delete customer?"
        message={
          deleteTarget
            ? `Remove ${deleteTarget.name} from your customer list? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

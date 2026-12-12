import { useState } from 'react';
import { SELLER_CATEGORIES } from '../../services/sellerService.js';
import { validateProduct } from '../../utils/validation.js';
import { downloadCsv, downloadXlsx, parseSpreadsheetFile } from '../../utils/exportFiles.js';
import Modal from '../Modal.jsx';

const SAMPLE_HEADERS = ['name', 'category', 'price', 'costPrice', 'stock', 'brand', 'description', 'ram', 'storage', 'processor', 'battery'];
const SAMPLE_ROWS = [
  ['NovaBook Air 14', 'Laptops', 52999, 41000, 12, 'NovaTech', 'Slim aluminum ultrabook for developers', '16GB RAM', '512GB SSD', 'Intel Core i5', '60Wh'],
  ['Apex Pro 5G', 'Smartphones', 26999, 20500, 25, 'Apex', '6.7-inch AMOLED 5G flagship phone', '8GB RAM', '256GB UFS', 'Snapdragon 7 Gen 3', '5000mAh'],
];

export default function BulkImportModal({ open, onClose, existingProducts = [], onImport }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);

  const reset = () => { setRows([]); setError(''); setSummary(null); };

  const handleClose = () => { reset(); onClose(); };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setSummary(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!parsed.length) {
        setError('No data rows found in the uploaded file.');
        return;
      }
      const existingNames = new Set(existingProducts.map((p) => String(p.name || '').trim().toLowerCase()));
      const seenBatch = new Set();

      const validated = parsed.map((raw, idx) => {
        const name = String(raw.name || raw.Name || raw['Product Name'] || '').trim();
        const categoryRaw = String(raw.category || raw.Category || '').trim();
        const category = SELLER_CATEGORIES.find((c) => c.toLowerCase() === categoryRaw.toLowerCase()) || categoryRaw;
        const price = String(raw.price ?? raw.Price ?? '').trim();
        const costPrice = String(raw.costPrice ?? raw['Cost Price'] ?? raw.cost ?? '').trim();
        const stock = String(raw.stock ?? raw.Stock ?? '0').trim();
        const brand = String(raw.brand || raw.Brand || '').trim();
        const description = String(raw.description || raw.Description || '').trim();

        const errs = validateProduct({ name, category, price, costPrice, stock, brand, description });
        if (category && !SELLER_CATEGORIES.includes(category)) {
          errs.category = `Category must be one of: ${SELLER_CATEGORIES.join(', ')}`;
        }
        const key = name.toLowerCase();
        const isDuplicate = key && (existingNames.has(key) || seenBatch.has(key));
        if (key) seenBatch.add(key);

        const specs = {};
        if (raw.ram || raw.RAM) specs.ram = String(raw.ram || raw.RAM).trim();
        if (raw.storage || raw.Storage) specs.storage = String(raw.storage || raw.Storage).trim();
        if (raw.processor || raw.Processor) specs.processor = String(raw.processor || raw.Processor).trim();
        if (raw.battery || raw.Battery) specs.battery = String(raw.battery || raw.Battery).trim();

        const errMessages = Object.values(errs);
        if (isDuplicate) errMessages.push('Duplicate product name');

        return {
          rowNum: idx + 2,
          name,
          category,
          price: Number(price),
          costPrice: costPrice !== '' ? Number(costPrice) : null,
          stock: Number(stock),
          brand,
          description,
          specs,
          valid: errMessages.length === 0,
          isDuplicate,
          reasons: errMessages,
        };
      });
      setRows(validated);
    } catch (err) {
      setError(err.message || 'Could not parse spreadsheet.');
    }
  };

  const validRows = rows.filter((r) => r.valid);
  const invalidRows = rows.filter((r) => !r.valid);

  const confirmImport = () => {
    if (!validRows.length) return;
    const result = onImport(validRows);
    setSummary({
      imported: result?.imported ?? validRows.length,
      failed: invalidRows.length + (result?.failed ?? 0),
    });
  };

  return (
    <Modal open={open} title="Bulk Product Upload (CSV / Excel)" onClose={handleClose}>
      <p className="muted">Upload a <strong>.csv</strong> or <strong>.xlsx</strong> file. Rows are validated and duplicates are flagged before importing.</p>

      <div className="state-actions" style={{ justifyContent: 'flex-start', marginBlock: 14 }}>
        <label className="button button-lime" style={{ cursor: 'pointer' }}>
          Choose CSV / XLSX file
          <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={handleFile} />
        </label>
        <button type="button" className="button button-outline" onClick={() => downloadCsv('novatech-bulk-template.csv', SAMPLE_HEADERS, SAMPLE_ROWS)}>
          Sample CSV
        </button>
        <button type="button" className="button button-outline" onClick={() => downloadXlsx('novatech-bulk-template.xlsx', 'Products', SAMPLE_HEADERS, SAMPLE_ROWS)}>
          Sample XLSX
        </button>
      </div>

      {error && <div className="form-alert" role="alert">{error}</div>}

      {summary && (
        <div className="demo-notice" role="status">
          <strong>Import complete:</strong> {summary.imported} product{summary.imported === 1 ? '' : 's'} imported, {summary.failed} skipped/invalid.
        </div>
      )}

      {rows.length > 0 && !summary && (
        <>
          <p style={{ fontSize: 13 }}>
            Preview: <strong>{validRows.length} valid</strong> · <strong style={{ color: '#e63946' }}>{invalidRows.length} invalid/duplicate</strong>
          </p>
          <div className="table-scroll" style={{ maxHeight: 280 }}>
            <table className="data-table">
              <thead><tr><th>Row</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.rowNum}>
                    <td>{r.rowNum}</td>
                    <td>{r.name || '—'}</td>
                    <td>{r.category || '—'}</td>
                    <td>{Number.isFinite(r.price) ? `₹${r.price}` : '—'}</td>
                    <td>{Number.isFinite(r.stock) ? r.stock : '—'}</td>
                    <td>
                      {r.valid
                        ? <span className="badge badge-delivered">Ready</span>
                        : <span className="badge badge-cancelled">{r.reasons.join('; ')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 16 }}>
            <button type="button" className="button button-lime" disabled={!validRows.length} onClick={confirmImport}>
              Import {validRows.length} valid product{validRows.length === 1 ? '' : 's'}
            </button>
            <button type="button" className="button button-outline" onClick={handleClose}>Close</button>
          </div>
        </>
      )}
    </Modal>
  );
}

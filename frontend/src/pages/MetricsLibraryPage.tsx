import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Code2,
  Copy,
  LayoutGrid,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { GovernedMetric } from '../types';
import { staggerContainer, staggerItem } from '../motion';
import { EmptyState } from '../components/PageKit';

interface MetricsLibraryPageProps {
  metrics: GovernedMetric[];
  onAddMetric: (metric: GovernedMetric) => void;
}

const CATEGORIES: ('All' | GovernedMetric['category'])[] = [
  'All',
  'Revenue',
  'Growth',
  'Retention',
  'Product',
  'Efficiency',
];

export const MetricsLibraryPage: React.FC<MetricsLibraryPageProps> = ({
  metrics,
  onAddMetric,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | GovernedMetric['category']>('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedMetric, setSelectedMetric] = useState<GovernedMetric | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCategory, setNewCategory] = useState<GovernedMetric['category']>('Product');
  const [newOwner, setNewOwner] = useState('Marcus Vance');
  const [newDescription, setNewDescription] = useState('');
  const [newSql, setNewSql] = useState(
    `SELECT\n  DATE_TRUNC('day', event_ts) AS day,\n  COUNT(DISTINCT workspace_id) AS metric_value\nFROM telemetry.fct_product_events\nGROUP BY 1;`,
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return metrics.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.owner.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [metrics, search, category]);

  const handleCopySql = (sql: string) => {
    navigator.clipboard?.writeText(sql).catch(() => {});
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1800);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const codeSlug =
      newCode.trim() ||
      `${newCategory.toLowerCase().slice(0, 3)}.${newName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}`;
    const created: GovernedMetric = {
      id: `gm-${Date.now()}`,
      name: newName.trim(),
      code: codeSlug,
      category: newCategory,
      status: 'Draft',
      owner: newOwner.trim() || 'Analytics Team',
      ownerRole: 'Metric Steward',
      currentValue: '—',
      deltaPct: 0,
      description:
        newDescription.trim() || 'Custom governed metric defined in Executive Analytics catalog.',
      sqlFormula: newSql,
      linkedBoards: ['Executive Home'],
      updatedAt: 'Just now',
      unit: 'count',
    };
    onAddMetric(created);
    setShowCreateModal(false);
    setNewName('');
    setNewCode('');
    setNewDescription('');
  };


  const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;

  const statusBadge = (status: GovernedMetric['status']) => {
    if (status === 'Verified') {
      return (
        <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-2)] whitespace-nowrap">
          <span className="dot bg-[var(--text-3)]" />
          Verified
        </span>
      );
    }
    if (status === 'Review') {
      return (
        <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-1)] whitespace-nowrap">
          <span className="dot bg-[var(--warn)]" />
          In review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-3)] whitespace-nowrap">
        <span className="dot border border-[var(--text-3)]" />
        Draft
      </span>
    );
  };

  const labelCls = 'block space-y-2';
  const labelText = 'block text-[12px] font-medium text-[var(--text-2)]';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            Metrics library
          </h1>
          <p className="text-[13px] text-[var(--text-2)]">
            Certified KPIs with SQL definitions, ownership, and dashboard lineage
          </p>
        </div>

        <button onClick={() => setShowCreateModal(true)} className="btn btn-primary">
          <Plus className="h-4 w-4" {...ICON} />
          <span>New metric</span>
        </button>
      </div>

      <div className="space-y-4">
        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-auto">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-3)]"
                {...ICON}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, owner…"
                aria-label="Search metrics"
                className="input w-full pl-8 sm:w-64"
              />
            </div>

            <div className="max-w-full overflow-x-auto">
              <div className="seg" role="group" aria-label="Category">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    data-active={category === cat}
                    aria-pressed={category === cat}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="seg" role="group" aria-label="View mode">
            <button
              onClick={() => setViewMode('table')}
              data-active={viewMode === 'table'}
              aria-pressed={viewMode === 'table'}
              title="Table view"
              aria-label="Table view"
            >
              <List className="h-3.5 w-3.5" {...ICON} />
            </button>
            <button
              onClick={() => setViewMode('cards')}
              data-active={viewMode === 'cards'}
              aria-pressed={viewMode === 'cards'}
              title="Cards view"
              aria-label="Cards view"
            >
              <LayoutGrid className="h-3.5 w-3.5" {...ICON} />
            </button>
          </div>
        </div>

        {/* Table or Cards View */}
        {filtered.length === 0 ? (
          <EmptyState
            className="matrix"
            title="No metrics match"
            message="Try a different search term or category."
            onClear={() => {
              setSearch('');
              setCategory('All');
            }}
          />
        ) : viewMode === 'table' ? (
          <motion.div
            variants={staggerItem}
            initial="hidden"
            animate="visible"
            className="matrix overflow-x-auto"
          >
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="seam-b text-[12px] font-medium text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-4 font-medium">Metric</th>
                  <th className="px-4 font-medium">Governance</th>
                  <th className="px-4 font-medium">Category</th>
                  <th className="px-4 font-medium">Owner</th>
                  <th className="px-4 text-right font-medium">Current</th>
                  <th className="px-4 font-medium">Linked boards</th>
                  <th className="px-4 text-right font-medium">SQL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMetric(m)}
                    className="row cursor-pointer"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[var(--text-1)]">{m.name}</div>
                      <div className="num text-[12px] text-[var(--text-3)]">{m.code}</div>
                    </td>
                    <td className="px-4 py-2.5">{statusBadge(m.status)}</td>
                    <td className="px-4 py-2.5 text-[var(--text-2)]">{m.category}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-[var(--text-1)]">{m.owner}</div>
                      <div className="text-[12px] text-[var(--text-3)]">{m.ownerRole}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="num font-medium text-[var(--text-1)]">{m.currentValue}</div>
                      <span
                        className={`delta ${
                          m.deltaPct > 0 ? 'delta-pos' : m.deltaPct < 0 ? 'delta-neg' : 'delta-flat'
                        }`}
                      >
                        {m.deltaPct >= 0 ? '+' : ''}
                        {m.deltaPct}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {m.linkedBoards.map((b) => (
                          <span key={b} className="tag">
                            {b}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMetric(m);
                        }}
                        className="btn btn-sm btn-ghost"
                      >
                        <Code2 className="h-3.5 w-3.5" {...ICON} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        ) : (
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {filtered.map((m) => (
              <motion.div
                key={m.id}
                variants={staggerItem}
                onClick={() => setSelectedMetric(m)}
                className="panel clickable cursor-pointer p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[14px] font-medium text-[var(--text-1)]">{m.name}</div>
                    <div className="num text-[12px] text-[var(--text-3)]">{m.code}</div>
                  </div>
                  {statusBadge(m.status)}
                </div>
                <p className="line-clamp-2 text-[13px] text-[var(--text-2)]">{m.description}</p>
                <div className="seam-t flex items-end justify-between pt-3">
                  <div className="text-[12px] text-[var(--text-3)]">
                    <div>Owner: {m.owner}</div>
                    <div className="num">Updated {m.updatedAt}</div>
                  </div>
                  <div className="num text-[18px] font-semibold text-[var(--text-1)]">
                    {m.currentValue}
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      {/* SQL Formula & Lineage Drawer */}
      {selectedMetric && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setSelectedMetric(null)}
          />
          <div className="drawer-enter relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow-pop)]">
            <div className="seam-b flex items-start justify-between gap-3 px-5 py-4">
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-[15px] font-medium text-[var(--text-1)]">
                    {selectedMetric.name}
                  </h3>
                  {statusBadge(selectedMetric.status)}
                </div>
                <div className="num text-[12px] text-[var(--text-3)]">{selectedMetric.code}</div>
              </div>
              <button
                onClick={() => setSelectedMetric(null)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-8">
              <p className="text-[13px] text-[var(--text-2)]">{selectedMetric.description}</p>

              <div className="matrix grid grid-cols-2 divide-x divide-[var(--border)]">
                <div className="p-4 space-y-1">
                  <div className="text-[12px] text-[var(--text-3)]">Metric steward</div>
                  <div className="font-medium text-[var(--text-1)]">{selectedMetric.owner}</div>
                  <div className="text-[12px] text-[var(--text-2)]">{selectedMetric.ownerRole}</div>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[12px] text-[var(--text-3)]">Latest value</div>
                  <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
                    {selectedMetric.currentValue}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[var(--text-1)]">
                    SQL definition
                  </span>
                  <button
                    onClick={() => handleCopySql(selectedMetric.sqlFormula)}
                    className="btn btn-sm btn-outline"
                  >
                    {copiedSql ? (
                      <Check className="h-3.5 w-3.5 text-[var(--pos)]" {...ICON} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" {...ICON} />
                    )}
                    <span>{copiedSql ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="well overflow-x-auto p-4">
                  <pre className="sql-code">{selectedMetric.sqlFormula}</pre>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[13px] font-medium text-[var(--text-1)]">
                  Downstream dashboards
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedMetric.linkedBoards.map((board) => (
                    <span key={board} className="tag">
                      {board}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Define New Metric Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setShowCreateModal(false)}
          />
          <form
            onSubmit={handleCreate}
            className="pop-enter relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow-pop)]"
          >
            <div className="panel-header">
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">New metric</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className={labelCls}>
                  <span className={labelText}>Display name</span>
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Expansion velocity"
                    className="input w-full"
                  />
                </label>
                <label className={labelCls}>
                  <span className={labelText}>Canonical code</span>
                  <input
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="fin.expansion_velocity"
                    className="input w-full"
                  />
                </label>
                <label className={labelCls}>
                  <span className={labelText}>Category</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as GovernedMetric['category'])}
                    className="input w-full"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelCls}>
                  <span className={labelText}>Owner</span>
                  <input
                    value={newOwner}
                    onChange={(e) => setNewOwner(e.target.value)}
                    className="input w-full"
                  />
                </label>
              </div>

              <label className={labelCls}>
                <span className={labelText}>Description</span>
                <input
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="How leadership should interpret this KPI…"
                  className="input w-full"
                />
              </label>

              <label className={labelCls}>
                <span className={labelText}>SQL formula</span>
                <div className="well p-1">
                  <textarea
                    rows={5}
                    value={newSql}
                    onChange={(e) => setNewSql(e.target.value)}
                    className="input sql-code w-full"
                  />
                </div>
              </label>
            </div>

            <div className="seam-t flex justify-end gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

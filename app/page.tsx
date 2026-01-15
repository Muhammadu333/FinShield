"use client";

import { useEffect, useMemo, useState } from "react";

type TransactionStatus = "approved" | "declined" | "pending";
type RiskTier = "low" | "medium" | "high";

type Transaction = {
  id: string;
  title: string;
  reference: string;
  amount: string;
  status: TransactionStatus;
  risk: RiskTier;
};

type Signal = {
  id: string;
  title: string;
  description: string;
  count: number;
  type: "velocity" | "geo" | "device" | "amount";
};

type Rule = {
  id: string;
  name: string;
  threshold: string;
  severity: RiskTier;
};

type DashboardData = {
  metrics: {
    transactions24h: number;
    transactionsChangePct: number;
    fraudBlocked: string;
    fraudChange: string;
    approvalRate: number;
    approvalDelta: number;
    avgRisk: number;
    riskDelta: number;
  };
  transactions: Transaction[];
  signals: Signal[];
  rules: Rule[];
};

const seedData: DashboardData = {
  metrics: {
    transactions24h: 84291,
    transactionsChangePct: 12.3,
    fraudBlocked: "$127K",
    fraudChange: "↑ 847 transactions",
    approvalRate: 98.2,
    approvalDelta: 0.3,
    avgRisk: 12.4,
    riskDelta: -2.1,
  },
  transactions: [
    {
      id: "t1",
      title: "Payment • Approved",
      reference: "tx_8f2a...4c91",
      amount: "-$1,250.00",
      status: "approved",
      risk: "low",
    },
    {
      id: "t2",
      title: "Transfer • Approved",
      reference: "tx_3e7b...9d12",
      amount: "+$5,000.00",
      status: "approved",
      risk: "low",
    },
    {
      id: "t3",
      title: "Payment • Declined",
      reference: "tx_1a4c...7f83",
      amount: "-$8,500.00",
      status: "declined",
      risk: "high",
    },
    {
      id: "t4",
      title: "Payment • Review",
      reference: "tx_9d2e...3a56",
      amount: "-$3,200.00",
      status: "pending",
      risk: "medium",
    },
  ],
  signals: [
    {
      id: "s1",
      title: "Velocity Exceeded",
      description: "Too many transactions",
      count: 247,
      type: "velocity",
    },
    {
      id: "s2",
      title: "Geo Mismatch",
      description: "Location anomaly",
      count: 89,
      type: "geo",
    },
    {
      id: "s3",
      title: "New Device",
      description: "Unknown fingerprint",
      count: 156,
      type: "device",
    },
    {
      id: "s4",
      title: "Amount Anomaly",
      description: "Unusual amount",
      count: 42,
      type: "amount",
    },
  ],
  rules: [
    { id: "r1", name: "High Velocity Block", threshold: "10 tx / 5m", severity: "high" },
    { id: "r2", name: "Geo Mismatch Review", threshold: "New country", severity: "medium" },
    { id: "r3", name: "Large Amount Alert", threshold: ">$5,000", severity: "medium" },
  ],
};

const storageKey = "finshield-data-v1";

const safeId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const loadData = (): DashboardData => {
  if (typeof window === "undefined") {
    return seedData;
  }
  const stored = window.localStorage.getItem(storageKey);
  if (!stored) {
    return seedData;
  }
  try {
    return JSON.parse(stored) as DashboardData;
  } catch {
    return seedData;
  }
};

const saveData = (data: DashboardData) => {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(storageKey, JSON.stringify(data));
};

export default function Home() {
  const [data, setData] = useState<DashboardData>(seedData);
  const [isReady, setIsReady] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [ruleDraft, setRuleDraft] = useState({
    name: "",
    threshold: "",
    severity: "medium" as RiskTier,
  });

  useEffect(() => {
    setData(loadData());
    setIsReady(true);
  }, []);

  useEffect(() => {
    if (isReady) {
      saveData(data);
    }
  }, [data, isReady]);

  const approvalChangeLabel = useMemo(() => {
    const sign = data.metrics.approvalDelta >= 0 ? "↑" : "↓";
    return `${sign} ${Math.abs(data.metrics.approvalDelta)}% vs last week`;
  }, [data.metrics.approvalDelta]);

  const riskChangeLabel = useMemo(() => {
    const sign = data.metrics.riskDelta >= 0 ? "↑" : "↓";
    return `${sign} ${Math.abs(data.metrics.riskDelta)} vs last week`;
  }, [data.metrics.riskDelta]);

  const addRule = () => {
    if (!ruleDraft.name.trim()) {
      return;
    }
    setData((prev) => ({
      ...prev,
      rules: [
        {
          id: safeId(),
          name: ruleDraft.name.trim(),
          threshold: ruleDraft.threshold.trim() || "Custom threshold",
          severity: ruleDraft.severity,
        },
        ...prev.rules,
      ],
    }));
    setRuleDraft({ name: "", threshold: "", severity: "medium" });
    setShowRuleModal(false);
  };

  const exportSnapshot = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "finshield-snapshot.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <span className="logo-text">FinShield</span>
        </div>
        <nav className="nav-section">
          <div className="nav-label">Overview</div>
          <a href="#" className="nav-item active">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            Dashboard
          </a>
          <a href="#" className="nav-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
            Analytics
          </a>
        </nav>
        <nav className="nav-section">
          <div className="nav-label">Security</div>
          <a href="#" className="nav-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            Fraud Engine
            <span className="nav-badge">12</span>
          </a>
          <a href="#" className="nav-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
            </svg>
            Compliance
          </a>
        </nav>
        <nav className="nav-section">
          <div className="nav-label">Ledger</div>
          <a href="#" className="nav-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            </svg>
            Transactions
          </a>
          <a href="#" className="nav-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="1" y="4" width="22" height="16" rx="2" />
              <line x1="1" y1="10" x2="23" y2="10" />
            </svg>
            Accounts
          </a>
        </nav>
      </aside>

      <main className="main">
        <header className="header">
          <div>
            <h1>Transaction Security</h1>
            <div className="status-badge">All systems operational</div>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <button className="btn btn-secondary" onClick={exportSnapshot}>
              Export
            </button>
            <button className="btn btn-primary" onClick={() => setShowRuleModal(true)}>
              + New Rule
            </button>
          </div>
        </header>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Transactions (24h)</div>
            <div className="stat-value">{data.metrics.transactions24h.toLocaleString()}</div>
            <div className="stat-change up">↑ {data.metrics.transactionsChangePct}% vs yesterday</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Fraud Blocked</div>
            <div className="stat-value">{data.metrics.fraudBlocked}</div>
            <div className="stat-change up">{data.metrics.fraudChange}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approval Rate</div>
            <div className="stat-value">{data.metrics.approvalRate}%</div>
            <div className="stat-change up">{approvalChangeLabel}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Avg Risk Score</div>
            <div className="stat-value">{data.metrics.avgRisk}</div>
            <div className="stat-change down">{riskChangeLabel}</div>
          </div>
        </div>

        <div className="content-row">
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Recent Transactions</h3>
              <a href="#" className="panel-action">
                View all →
              </a>
            </div>
            <div>
              {data.transactions.map((transaction) => (
                <div className="tx-item" key={transaction.id}>
                  <div className={`tx-status ${transaction.status}`} />
                  <div className="tx-info">
                    <h4>{transaction.title}</h4>
                    <p>{transaction.reference}</p>
                  </div>
                  <span className={`tx-amount ${transaction.amount.startsWith("+") ? "positive" : ""}`}>
                    {transaction.amount}
                  </span>
                  <span className={`tx-risk ${transaction.risk}`}>{transaction.risk}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Fraud Signals (24h)</h3>
              <a href="#" className="panel-action">
                Configure →
              </a>
            </div>
            <div>
              {data.signals.map((signal) => (
                <div className="signal-item" key={signal.id}>
                  <div className="signal-info">
                    <div className={`signal-icon ${signal.type}`}>
                      {signal.type === "velocity" && (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                        </svg>
                      )}
                      {signal.type === "geo" && (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <line x1="2" y1="12" x2="22" y2="12" />
                        </svg>
                      )}
                      {signal.type === "device" && (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="5" y="2" width="14" height="20" rx="2" />
                        </svg>
                      )}
                      {signal.type === "amount" && (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="12" y1="1" x2="12" y2="23" />
                          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                        </svg>
                      )}
                    </div>
                    <div className="signal-text">
                      <h4>{signal.title}</h4>
                      <p>{signal.description}</p>
                    </div>
                  </div>
                  <span className="signal-count">{signal.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Active Rules</h3>
            <span className="panel-action">{data.rules.length} rules</span>
          </div>
          <div className="rules-list">
            {data.rules.map((rule) => (
              <div className="rule-item" key={rule.id}>
                <div>
                  <div>{rule.name}</div>
                  <div className="rule-meta">{rule.threshold}</div>
                </div>
                <span className={`tx-risk ${rule.severity}`}>{rule.severity}</span>
              </div>
            ))}
          </div>
        </div>
      </main>

      {showRuleModal && (
        <div className="modal-backdrop" onClick={() => setShowRuleModal(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h3>Create Fraud Rule</h3>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="ruleName">Rule name</label>
                <input
                  id="ruleName"
                  placeholder="Velocity threshold"
                  value={ruleDraft.name}
                  onChange={(event) =>
                    setRuleDraft((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              </div>
              <div className="form-field">
                <label htmlFor="ruleThreshold">Threshold</label>
                <input
                  id="ruleThreshold"
                  placeholder="10 tx / 5m"
                  value={ruleDraft.threshold}
                  onChange={(event) =>
                    setRuleDraft((prev) => ({ ...prev, threshold: event.target.value }))
                  }
                />
              </div>
              <div className="form-field">
                <label htmlFor="ruleSeverity">Severity</label>
                <select
                  id="ruleSeverity"
                  value={ruleDraft.severity}
                  onChange={(event) =>
                    setRuleDraft((prev) => ({ ...prev, severity: event.target.value as RiskTier }))
                  }
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowRuleModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={addRule}>
                Save rule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

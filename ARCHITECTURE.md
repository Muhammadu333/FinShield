# FinShield — Fintech Security API

## Overview

Enterprise-grade transaction security API for fintech platforms. Fraud detection, PCI-DSS compliance patterns, and real-time risk scoring using ledger-first architecture.

**Positioning:** Demonstrates fintech security expertise, compliance knowledge, and production-grade financial systems.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT APPLICATIONS                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Mobile     │  │  Web        │  │  Merchant   │  │  Partner    │    │
│  │  Banking    │  │  Dashboard  │  │  Portal     │  │  APIs       │    │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘    │
└─────────┼────────────────┼────────────────┼────────────────┼────────────┘
          └────────────────┴────────┬───────┴────────────────┘
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      API GATEWAY (Kong + mTLS)                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Rate       │  │  Auth       │  │  Idempotency│  │  Request    │    │
│  │  Limiting   │  │  JWT/API Key│  │  Keys       │  │  Signing    │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└─────────────────────────────────────────┬───────────────────────────────┘
                                          │
        ┌─────────────────────────────────┼─────────────────────────────────┐
        │                                 │                                 │
        ▼                                 ▼                                 ▼
┌───────────────────┐          ┌───────────────────┐          ┌───────────────────┐
│  TRANSACTION SVC  │          │   FRAUD ENGINE    │          │  COMPLIANCE SVC   │
│                   │          │                   │          │                   │
│  • Create tx      │◀────────▶│  • Risk scoring   │◀────────▶│  • KYC/AML        │
│  • Validate       │          │  • ML detection   │          │  • Sanctions      │
│  • Process        │          │  • Rules engine   │          │  • PEP screening  │
│  • Settle         │          │  • Velocity check │          │  • Reporting      │
└─────────┬─────────┘          └─────────┬─────────┘          └─────────┬─────────┘
          │                              │                              │
          └──────────────────────────────┼──────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      LEDGER SERVICE (Source of Truth)                    │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐│
│  │                    DOUBLE-ENTRY LEDGER                             ││
│  │                                                                     ││
│  │   Every transaction = Debit Entry + Credit Entry                   ││
│  │   Balance = SUM(credits) - SUM(debits) for account                ││
│  │                                                                     ││
│  │   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐        ││
│  │   │   DEBIT     │     │   CREDIT    │     │  METADATA   │        ││
│  │   │   Account   │────▶│   Account   │────▶│  Reference  │        ││
│  │   │   Amount    │     │   Amount    │     │  Timestamp  │        ││
│  │   └─────────────┘     └─────────────┘     └─────────────┘        ││
│  └────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────┬───────────────────────────────┘
                                          │
                                          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         EVENT BUS (Kafka)                                │
│                                                                          │
│  tx.created │ tx.validated │ fraud.scored │ tx.approved │ tx.settled    │
│  tx.declined │ compliance.checked │ ledger.posted │ audit.logged        │
└─────────────────────────────────────────────────────────────────────────┘
                                          │
        ┌─────────────────────────────────┼─────────────────────────────┐
        │                                 │                             │
        ▼                                 ▼                             ▼
┌───────────────────┐          ┌───────────────────┐        ┌───────────────────┐
│    PostgreSQL     │          │      Redis        │        │   ElasticSearch   │
│                   │          │                   │        │                   │
│  • Ledger entries │          │  • Hot balances   │        │  • Audit logs     │
│  • Accounts       │          │  • Rate limits    │        │  • Tx search      │
│  • Settlements    │          │  • Fraud cache    │        │  • Analytics      │
│  • Compliance     │          │  • Sessions       │        │  • Reporting      │
└───────────────────┘          └───────────────────┘        └───────────────────┘
```

---

## Core Services

### 1. Transaction Service (Go)

```go
// transaction/service.go

package transaction

type TransactionStatus string

const (
    StatusPending   TransactionStatus = "pending"
    StatusValidated TransactionStatus = "validated"
    StatusApproved  TransactionStatus = "approved"
    StatusDeclined  TransactionStatus = "declined"
    StatusSettled   TransactionStatus = "settled"
    StatusFailed    TransactionStatus = "failed"
)

type Transaction struct {
    ID              uuid.UUID         `json:"id"`
    IdempotencyKey  string            `json:"idempotency_key"`
    Type            string            `json:"type"`
    Status          TransactionStatus `json:"status"`
    SourceAccountID uuid.UUID         `json:"source_account_id"`
    DestAccountID   uuid.UUID         `json:"dest_account_id"`
    Amount          decimal.Decimal   `json:"amount"`
    Currency        string            `json:"currency"`
    RiskScore       float64           `json:"risk_score"`
    FraudSignals    []string          `json:"fraud_signals"`
    ComplianceFlags []string          `json:"compliance_flags"`
    CreatedAt       time.Time         `json:"created_at"`
    SettledAt       *time.Time        `json:"settled_at"`
}

type Service struct {
    repo       Repository
    ledger     *ledger.Service
    fraud      *fraud.Engine
    compliance *compliance.Service
    kafka      *kafka.Producer
}

func (s *Service) CreateTransaction(ctx context.Context, req *CreateRequest) (*Transaction, error) {
    // Check idempotency
    if existing, _ := s.repo.GetByIdempotencyKey(ctx, req.IdempotencyKey); existing != nil {
        return existing, nil
    }
    
    tx := &Transaction{
        ID:              uuid.New(),
        IdempotencyKey:  req.IdempotencyKey,
        Type:            req.Type,
        Status:          StatusPending,
        SourceAccountID: req.SourceAccountID,
        DestAccountID:   req.DestAccountID,
        Amount:          req.Amount,
        Currency:        req.Currency,
        CreatedAt:       time.Now().UTC(),
    }
    
    // Validate accounts and balance
    if err := s.validateAccounts(ctx, tx); err != nil {
        return nil, err
    }
    
    s.repo.Save(ctx, tx)
    s.kafka.Publish("finshield.tx.created", tx)
    
    // Async pipeline
    go s.processPipeline(context.Background(), tx)
    
    return tx, nil
}

func (s *Service) processPipeline(ctx context.Context, tx *Transaction) {
    // 1. Fraud scoring
    fraudResult, _ := s.fraud.Score(ctx, tx)
    tx.RiskScore = fraudResult.Score
    tx.FraudSignals = fraudResult.Signals
    
    // 2. Compliance check
    compResult, _ := s.compliance.Check(ctx, tx)
    tx.ComplianceFlags = compResult.Flags
    
    // 3. Decision
    if fraudResult.Decision == "approve" && len(compResult.Blockers) == 0 {
        tx.Status = StatusApproved
        
        // 4. Post to ledger
        s.postToLedger(ctx, tx)
        
        tx.Status = StatusSettled
        now := time.Now().UTC()
        tx.SettledAt = &now
    } else {
        tx.Status = StatusDeclined
    }
    
    s.repo.Save(ctx, tx)
}

func (s *Service) postToLedger(ctx context.Context, tx *Transaction) error {
    entries := []*ledger.Entry{
        {AccountID: tx.SourceAccountID, Type: ledger.Debit, Amount: tx.Amount},
        {AccountID: tx.DestAccountID, Type: ledger.Credit, Amount: tx.Amount},
    }
    return s.ledger.Post(ctx, entries)
}
```

### 2. Fraud Detection Engine (Python)

```python
# fraud/engine.py

@dataclass
class FraudResult:
    score: float
    signals: List[str]
    decision: str
    processing_time_ms: int

class FraudEngine:
    def __init__(self, config: dict):
        self.redis = redis.Redis.from_url(config["redis_url"])
        self.model = self._load_model(config["model_path"])
        self.rules = RulesEngine(config["rules"])
        self.velocity = VelocityChecker(self.redis)
        
    async def score(self, request: FraudRequest) -> FraudResult:
        start = datetime.now()
        signals = []
        
        # Layer 1: Rules
        signals.extend(await self.rules.evaluate(request))
        
        # Layer 2: Velocity
        signals.extend(await self.velocity.check(request))
        
        # Layer 3: ML
        features = self._extract_features(request)
        ml_score = self.model.predict_proba([features])[0][1] * 100
        
        # Layer 4: Reputation
        signals.extend(await self._check_reputation(request))
        
        final_score = self._calculate_score(ml_score, signals)
        
        decision = "decline" if final_score >= 80 else "review" if final_score >= 50 else "approve"
        
        return FraudResult(
            score=final_score,
            signals=signals,
            decision=decision,
            processing_time_ms=int((datetime.now() - start).total_seconds() * 1000)
        )

class VelocityChecker:
    async def check(self, request: FraudRequest) -> List[str]:
        signals = []
        
        count_1h = await self._get_count(request.source_account_id, hours=1)
        count_24h = await self._get_count(request.source_account_id, hours=24)
        
        if count_1h > 10:
            signals.append("HIGH:velocity_1h_exceeded")
        if count_24h > 50:
            signals.append("HIGH:velocity_24h_exceeded")
            
        amount_1h = await self._get_amount(request.source_account_id, hours=1)
        if amount_1h > Decimal("10000"):
            signals.append("HIGH:amount_velocity_exceeded")
            
        await self._record_transaction(request)
        return signals
```

### 3. Ledger Service (Go)

```go
// ledger/service.go

type Entry struct {
    ID           uuid.UUID       `json:"id"`
    AccountID    uuid.UUID       `json:"account_id"`
    Type         EntryType       `json:"type"`
    Amount       decimal.Decimal `json:"amount"`
    Currency     string          `json:"currency"`
    Reference    string          `json:"reference"`
    Timestamp    time.Time       `json:"timestamp"`
    PreviousHash string          `json:"previous_hash"`
    Hash         string          `json:"hash"`
    Sequence     int64           `json:"sequence"`
}

func (s *Service) Post(ctx context.Context, entries []*Entry) error {
    // Validate double-entry
    if err := s.validateDoubleEntry(entries); err != nil {
        return err
    }
    
    // Acquire sequence lock
    lock, _ := s.acquireLock(ctx)
    defer lock.Release()
    
    // Build hash chain
    lastEntry, _ := s.repo.GetLatestEntry(ctx)
    previousHash := ""
    sequence := int64(0)
    if lastEntry != nil {
        previousHash = lastEntry.Hash
        sequence = lastEntry.Sequence
    }
    
    timestamp := time.Now().UTC()
    for _, entry := range entries {
        sequence++
        entry.ID = uuid.New()
        entry.Timestamp = timestamp
        entry.PreviousHash = previousHash
        entry.Sequence = sequence
        entry.Hash = s.calculateHash(entry)
        previousHash = entry.Hash
    }
    
    // Atomic insert
    s.repo.InsertBatch(ctx, entries)
    
    // Update cache, emit events
    for _, entry := range entries {
        s.updateCachedBalance(ctx, entry)
        s.kafka.Publish("finshield.ledger.posted", entry)
    }
    
    return nil
}

func (s *Service) validateDoubleEntry(entries []*Entry) error {
    byCurrency := make(map[string]decimal.Decimal)
    
    for _, entry := range entries {
        if entry.Type == Debit {
            byCurrency[entry.Currency] = byCurrency[entry.Currency].Sub(entry.Amount)
        } else {
            byCurrency[entry.Currency] = byCurrency[entry.Currency].Add(entry.Amount)
        }
    }
    
    for currency, balance := range byCurrency {
        if !balance.IsZero() {
            return fmt.Errorf("currency %s does not balance", currency)
        }
    }
    return nil
}

func (s *Service) GetBalance(ctx context.Context, accountID uuid.UUID) (decimal.Decimal, error) {
    credits, _ := s.repo.SumCredits(ctx, accountID)
    debits, _ := s.repo.SumDebits(ctx, accountID)
    return credits.Sub(debits), nil
}

func (s *Service) VerifyIntegrity(ctx context.Context, fromSeq, toSeq int64) (*IntegrityReport, error) {
    entries, _ := s.repo.GetEntriesRange(ctx, fromSeq, toSeq)
    
    report := &IntegrityReport{Valid: true}
    var previousHash string
    
    for i, entry := range entries {
        if i > 0 && entry.PreviousHash != previousHash {
            report.Valid = false
            report.Errors = append(report.Errors, fmt.Sprintf("Chain broken at %d", entry.Sequence))
        }
        if s.calculateHash(entry) != entry.Hash {
            report.Valid = false
            report.Errors = append(report.Errors, fmt.Sprintf("Invalid hash at %d", entry.Sequence))
        }
        previousHash = entry.Hash
    }
    
    return report, nil
}
```

---

## Database Schema

```sql
-- Accounts
CREATE TABLE accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    account_type VARCHAR(50) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, account_type, currency)
);

-- Ledger Entries (IMMUTABLE)
CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    entry_type VARCHAR(10) NOT NULL CHECK (entry_type IN ('debit', 'credit')),
    amount DECIMAL(20, 8) NOT NULL CHECK (amount > 0),
    currency VARCHAR(3) NOT NULL,
    reference VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    sequence BIGINT NOT NULL UNIQUE,
    previous_hash VARCHAR(64) NOT NULL,
    hash VARCHAR(64) NOT NULL UNIQUE
);

CREATE INDEX idx_ledger_account ON ledger_entries(account_id);
CREATE INDEX idx_ledger_reference ON ledger_entries(reference);

-- Transactions
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(255) UNIQUE NOT NULL,
    type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    source_account_id UUID REFERENCES accounts(id),
    dest_account_id UUID REFERENCES accounts(id),
    amount DECIMAL(20, 8) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    risk_score DECIMAL(5, 2),
    fraud_signals TEXT[],
    compliance_flags TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    settled_at TIMESTAMP WITH TIME ZONE
);

-- Compliance
CREATE TABLE compliance_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    check_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    result JSONB NOT NULL,
    checked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Audit Log (Immutable)
CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    event_type VARCHAR(100) NOT NULL,
    actor_id UUID,
    resource_type VARCHAR(100),
    resource_id UUID,
    action VARCHAR(100) NOT NULL,
    outcome VARCHAR(20) NOT NULL,
    details JSONB DEFAULT '{}',
    checksum VARCHAR(64) NOT NULL
);

-- Balance View (Derived)
CREATE MATERIALIZED VIEW account_balances AS
SELECT 
    account_id,
    currency,
    COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE 0 END), 0) -
    COALESCE(SUM(CASE WHEN entry_type = 'debit' THEN amount ELSE 0 END), 0) AS balance
FROM ledger_entries
GROUP BY account_id, currency;
```

---

## Kafka Topics

```yaml
topics:
  - name: finshield.tx.created
    partitions: 12
    retention: 7d
    
  - name: finshield.tx.validated
    partitions: 12
    retention: 7d
    
  - name: finshield.tx.settled
    partitions: 12
    retention: 30d
    
  - name: finshield.tx.declined
    partitions: 6
    retention: 90d
    
  - name: finshield.fraud.scored
    partitions: 12
    retention: 30d
    
  - name: finshield.compliance.checked
    partitions: 6
    retention: 90d
    
  - name: finshield.ledger.posted
    partitions: 12
    retention: 365d
    
  - name: finshield.audit.log
    partitions: 12
    retention: 365d
    cleanup.policy: compact
```

---

## API Specification

```yaml
openapi: 3.0.3
info:
  title: FinShield API
  version: 1.0.0

paths:
  /v1/transactions:
    post:
      summary: Create transaction
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [idempotency_key, type, source_account_id, dest_account_id, amount, currency]
              properties:
                idempotency_key:
                  type: string
                type:
                  type: string
                  enum: [payment, transfer, refund]
                source_account_id:
                  type: string
                  format: uuid
                dest_account_id:
                  type: string
                  format: uuid
                amount:
                  type: string
                currency:
                  type: string
                  
  /v1/accounts/{id}/balance:
    get:
      summary: Get balance
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  available:
                    type: string
                  pending:
                    type: string
                    
  /v1/fraud/score:
    post:
      summary: Score transaction risk
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  score:
                    type: number
                  signals:
                    type: array
                    items:
                      type: string
                  decision:
                    type: string
                    enum: [approve, review, decline]
```

---

## Directory Structure

```
finshield/
├── cmd/
│   ├── api/main.go
│   └── worker/main.go
├── internal/
│   ├── transaction/
│   ├── ledger/
│   ├── fraud/
│   └── compliance/
├── pkg/
│   └── crypto/
├── api/openapi.yaml
├── migrations/
├── deployments/
│   ├── kubernetes/
│   └── terraform/
└── README.md
```

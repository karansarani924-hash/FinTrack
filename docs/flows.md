# FinTrack flows

## Architecture
```mermaid
flowchart LR
 Browser --> NextJS -->|same origin API rewrite| FastAPI
 FastAPI --> PostgreSQL
 FastAPI --> Redis
 FastAPI --> Tesseract
 FastAPI --> ScikitLearn
 FastAPI -->|consent only| LLM
 Scheduler --> PostgreSQL
 Scheduler --> SMTP
```

## Data model
```mermaid
erDiagram
 USERS ||--o{ ACCOUNTS : owns
 USERS ||--o{ CATEGORIES : defines
 USERS ||--o{ TOKENS : holds
 USERS ||--o{ BUDGETS : plans
 USERS ||--o{ NOTIFICATIONS : receives
 USERS ||--o{ MESSAGES : asks
 USERS ||--o{ INVESTMENTS : tracks
 USERS ||--o{ GOALS : sets
 USERS ||--o{ RECEIPTS : stores
 USERS ||--o{ FORECASTS : caches
 ACCOUNTS ||--o{ TRANSACTIONS : records
 RECEIPTS o|--o{ TRANSACTIONS : documents
 ACCOUNTS ||--o{ TRANSFERS : sends
 ACCOUNTS ||--o{ TRANSFERS : receives
 ACCOUNTS ||--o{ IPOS : reserves
 ACCOUNTS ||--o{ SUBSCRIPTIONS : pays
 INVESTMENTS ||--o{ SALES : reduces
 INVESTMENTS ||--o{ PRICES : values
 GOALS ||--o{ CONTRIBUTIONS : changes
```

## Use cases
```mermaid
flowchart LR
 Person --> Authenticate --> Ledger
 Ledger --> Record
 Ledger --> Import --> Review --> Record
 Ledger --> Transfer
 Person --> Plan --> Budgets
 Plan --> Goals
 Plan --> Holdings
 Person --> Reports
 Person --> Assistant
```

## Authentication
```mermaid
sequenceDiagram
 Browser->>API: Credentials and custom header
 API->>DB: Fetch Argon2 hash
 API->>DB: Insert token digests
 API-->>Browser: HttpOnly access and refresh cookies
 Browser->>API: Request after access expires
 API-->>Browser: 401
 Browser->>API: Refresh
 API->>DB: Consume old token and insert new pair
 API-->>Browser: Rotated cookies
```

## Transaction processing
```mermaid
sequenceDiagram
 Browser->>API: Confirm transaction
 API->>API: Check session and validate decimal fields
 API->>DB: Check owner of account and receipt
 API->>DB: Insert and commit
 Browser->>API: Request updated dashboard
 API->>DB: Query owner ledger
 API-->>Browser: Totals and charts
```

## Assistant
```mermaid
flowchart TD
 Question --> Session --> Totals --> Rules
 Rules -->|specialized request| Reply
 Rules -->|general question| Consent
 Consent -->|yes and configured| Explanation
 Consent -->|no| Reply
 Explanation -->|qualitative commentary or fallback| Reply
 Reply --> History
```

## Expense forecast
```mermaid
flowchart LR
 Expenses --> CompletedMonths --> CategoryMatrix
 CategoryMatrix --> Average
 CategoryMatrix --> ChronologicalSplit --> Regression --> Metrics
 Metrics --> Compare
 Average --> Compare
 Compare --> Refit --> Cache
 Expenses --> IsolationForest --> Alerts
```
══════════════════════════════════════════════════════════════════════════
#  ██████╗  ██████╗ ██╗   ██╗██████╗  ██████╗ ███████╗
#  ██╔══██╗██╔═══██╗██║   ██║██╔══██╗██╔═══██╗██╔════╝
#  ██████╔╝██║   ██║██║   ██║██████╔╝██║   ██║███████╗
#  ██╔══██╗██║   ██║██║   ██║██╔═══╝ ██║   ██║╚════██║
#  ██████╔╝╚██████╔╝╚██████╔╝██║     ╚██████╔╝███████║
#  ╚═════╝  ╚═════╝  ╚═════╝ ╚═╝      ╚═════╝ ╚══════╝
#                     BROKER
# ═══════════════════════════════════════════════════════════════════════════
#  Institutional-Grade Hashrate Arbitrage Platform
# ═══════════════════════════════════════════════════════════════════════════

![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=next.js&logoColor=white)
![Bitcoin](https://img.shields.io/badge/Bitcoin-Native-F7931A?style=flat-square&logo=bitcoin&logoColor=white)
![Solana](https://img.shields.io/badge/Solana-Compatible-14F195?style=flat-square&logo=solana&logoColor=black)
![License](https://img.shields.io/badge/License-Proprietary-red?style=flat-square)
![Status](https://img.shields.io/badge/Status-Production--Ready-green?style=flat-square)

---

## 📋 Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Directory Structure](#directory-structure)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Provider Integrations](#provider-integrations)
- [Treasury Management](#treasury-management)
- [Voltage Integration](#voltage-integration)
- [LEDN Integration](#ledn-integration)
- [Reinvestment Strategies](#reinvestment-strategies)
- [Security](#security)
- [Development](#development)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## 🎯 Overview

**BOB Hashrate Broker** is an institutional-grade autonomous agent that identifies, evaluates, and executes hashrate arbitrage opportunities across multiple mining pools and marketplaces. The platform maximizes Bitcoin yield by:

1. **Scanning** multiple hashrate providers in real-time
2. **Analyzing** profitability across algorithms and regions
3. **Executing** optimal orders automatically
4. **Managing** treasury with LEDN and Voltage yield integrations
5. **Reinvesting** profits according to configurable strategies

### Value Proposition

```
┌─────────────────────────────────────────────────────────────────────────┐
│  TRADITIONAL MINING              │  BOB HASHRATE BROKER                 │
├─────────────────────────────────────────────────────────────────────────┤
│  High CAPEX (hardware costs)     │  Zero CAPEX (rent hashrate)          │
│  Fixed location, one pool         │  Dynamic, multi-provider arbitrage   │
│  Manual monitoring 24/7          │  Autonomous agent operation          │
│  Exposure to difficulty spikes    │  Duration-limited contracts          │
│  Idle hashrate during repairs     │  Instant provider switching          │
│  Complex treasury management      │  Integrated yield optimization       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## ✨ Features

### Core Capabilities

| Feature | Description |
|---------|-------------|
| 🔍 **Multi-Provider Scanning** | Real-time hashrate offer discovery across Nicehash, Binance Pool, F2Pool, ViaBTC, Braiins, and custom rigs |
| ⚡ **Automated Execution** | One-click or fully autonomous order execution with configurable risk parameters |
| 💰 **Treasury Management** | BTC-native treasury with UTxO management, multi-sig support, and Lightning integration |
| 🏦 **LEDN Integration** | Automated yield optimization with deposit/withdraw automation including OTP handling |
| ⚡ **Voltage Integration** | Cloud mining infrastructure with line of credit management and automated billing |
| 🔄 **Reinvestment Engine** | Three strategy profiles: Conservative, Balanced, Aggressive — fully customizable |
| 📊 **Real-Time Dashboard** | Industrial techno UI with live metrics, profit tracking, and system health |

### Technical Highlights

- **Type-Safe End-to-End**: Full TypeScript with Zod validation schemas
- **Audit-Ready Logging**: Every action logged with timestamps and request IDs
- **Modular Architecture**: Plugin-based scanner/executor system for easy provider additions
- **Fault-Tolerant**: Automatic retry logic, circuit breakers, and graceful degradation
- **Investor Reporting**: Built-in metrics for ROI, profit margins, and risk exposure

---

## 🏗️ Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              BOB HASHRATE BROKER                                │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  ┌─────────────┐    ┌─────────────────────────────────────────────────────┐   │
│  │   DASHBOARD │    │                    AGENT CORE                       │   │
│  │  (Next.js)  │◄──►│  ┌───────────┐  ┌───────────┐  ┌───────────────┐  │   │
│  │             │    │  │  SCANNER  │─►│  ANALYZER │─►│   EXECUTOR    │  │   │
│  │  ▓▓▓▓▓▓▓▓▓  │    │  └─────┬─────┘  └───────────┘  └───────┬───────┘  │   │
│  │  Live Data  │    │        │                              │          │   │
│  └─────────────┘    │        ▼                              ▼          │   │
│                     │  ┌───────────┐                  ┌───────────┐    │   │
│                     │  │ PROVIDERS │                  │ EXCHANGES │    │   │
│                     │  │ • Nicehash│                  │ • Binance │    │   │
│                     │  │ • Binance │                  │ • Kraken  │    │   │
│                     │  │ • F2Pool  │                  │ • Bybit   │    │   │
│                     │  │ • ViaBTC  │                  └───────────┘    │   │
│                     │  │ • Braiins │                                   │   │
│                     │  └───────────┘                                   │   │
│                     └─────────────────────────────────────────────────────┘   │
│                                      │                                          │
│                                      ▼                                          │
│  ┌─────────────────────────────────────────────────────────────────────────┐  │
│  │                          INFRASTRUCTURE LAYER                           │  │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────────────┐ │  │
│  │  │ PostgreSQL│  │  Redis   │  │  Queue   │  │     TREASURY + LEDN    │ │  │
│  │  │ (Prisma) │  │  Cache   │  │ (BullMQ) │  │  • Wallet Management   │ │  │
│  │  └──────────┘  └──────────┘  └──────────┘  │  • Yield Optimization  │ │  │
│  │                                            │  • Automated Deposits  │ │  │
│  │                                            └────────────────────────┘ │  │
│  └─────────────────────────────────────────────────────────────────────────┘  │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
1. SCAN PHASE
   ┌──────────┐     ┌──────────┐     ┌──────────┐
   │ Provider │────►│  Scanner │────►│  Redis   │ (cached offers)
   │   API    │     │  Module  │     │  Cache   │
   └──────────┘     └──────────┘     └──────────┘
                         │
                         ▼
2. ANALYZE PHASE    ┌──────────┐
   ┌──────────┐     │ Strategy │
   │ Market   │────►│  Engine  │────► Profitability Score
   │   Data   │     │          │
   └──────────┘     └──────────┘
                         │
                         ▼
3. EXECUTE PHASE    ┌──────────┐     ┌──────────┐
   ┌──────────┐     │ Executor │────►│ Treasury │
   │ Decision │────►│  Module  │     │ Manager  │
   └──────────┘     └──────────┘     └──────────┘
                         │
                         ▼
4. REINVEST PHASE   ┌──────────┐
   ┌──────────┐     │  LEDN    │────► Yield Account
   │ Profits  │────►│  Client  │
   └──────────┘     └──────────┘
```

---

## 📁 Directory Structure

```
bob-hashrate-broker/
│
├── src/
│   │
│   ├── agents/
│   │   └── hashrate-broker-agent.ts       # Core orchestrator & autonomous agent
│   │
│   ├── app/                               # Next.js App Router
│   │   │
│   │   ├── api/                           # API Routes
│   │   │   ├── admin/[action]/route.ts   # Admin action endpoints
│   │   │   ├── auth/[...nextauth]/route.ts # NextAuth.js authentication
│   │   │   ├── mining/execute/route.ts   # Mining order execution
│   │   │   ├── mining/scan/route.ts      # Provider scanning
│   │   │   ├── mining/status/route.ts    # Mining status queries
│   │   │   ├── middleware.ts              # API middleware
│   │   │   └── webhooks/[provider]/route.ts # Provider webhook handlers
│   │   │
│   │   ├── dashboard/                     # Dashboard pages
│   │   │   ├── layout.tsx                 # Dashboard layout
│   │   │   ├── page.tsx                    # Home overview
│   │   │   ├── ledn/page.tsx               # LEDN integration page
│   │   │   ├── mining/page.tsx             # Mining dashboard
│   │   │   ├── settings/page.tsx           # Settings page
│   │   │   ├── strategy/page.tsx           # Strategy configuration
│   │   │   ├── treasury/page.tsx           # Treasury management
│   │   │   └── voltage/page.tsx            # Voltage integration
│   │   │
│   │   └── layout.tsx                      # Root layout
│   │
│   ├── components/                         # React components
│   │   ├── notifications/container.tsx    # Notification system
│   │   └── ui/                             # UI components
│   │       ├── global-loading.tsx          # Global loading state
│   │       └── maintenance-banner.tsx      # Maintenance banner
│   │
│   ├── config/                             # Configuration files
│   │   ├── constants.ts                    # System constants
│   │   ├── providers.ts                    # Provider configurations
│   │   ├── strategies.ts                   # Reinvestment strategies
│   │   └── voltage.ts                      # Voltage configuration
│   │
│   ├── lib/                                # Shared utilities
│   │   ├── crypto.ts                       # Cryptographic utilities
│   │   ├── logger.ts                       # Logging configuration
│   │   ├── prisma.ts                       # Prisma client
│   │   ├── queue.ts                        # Queue management
│   │   ├── redis.ts                        # Redis client
│   │   ├── totp.ts                         # TOTP authentication
│   │   ├── utils.ts                        # Helper functions
│   │   └── voltage-client.ts               # Voltage API client
│   │
│   ├── middleware/                         # Express middleware
│   │   ├── auth.ts                         # Authentication middleware
│   │   ├── error-handler.ts                # Error handling
│   │   ├── logging.ts                      # Request logging
│   │   ├── rate-limit.ts                   # Rate limiting
│   │   └── validation.ts                   # Request validation
│   │
│   ├── modules/                            # Core business modules
│   │   ├── executor/                       # Order execution
│   │   │   ├── [exchange]-executor.ts      # Dynamic exchange executor
│   │   │   ├── base-executor.ts             # Abstract base executor
│   │   │   ├── braiins-executor.ts         # Braiins execution
│   │   │   └── index.ts                     # Module exports
│   │   │
│   │   ├── ledn/                           # LEDN integration
│   │   │   ├── email-service.ts            # Email OTP extraction
│   │   │   ├── index.ts                     # Module exports
│   │   │   ├── ledn-orchestrator.ts         # LEDN automation coordinator
│   │   │   └── playwright-automation.ts    # Browser automation
│   │   │
│   │   ├── reinvestment/                   # Profit reinvestment
│   │   │   ├── index.ts                     # Module exports
│   │   │   └── strategy-engine.ts          # Strategy execution engine
│   │   │
│   │   ├── scanner/                        # Provider scanning
│   │   │   ├── base-scanner.ts             # Abstract base scanner
│   │   │   ├── binance-scanner.ts          # Binance Pool scanner
│   │   │   ├── braiins.ts                  # Braiins/Slush Pool scanner
│   │   │   ├── f2pool-scanner.ts           # F2Pool scanner
│   │   │   ├── index.ts                     # Module exports
│   │   │   ├── mining-rigs-scanner.ts      # Custom rig scanner
│   │   │   ├── nicehash-scanner.ts         # Nicehash scanner
│   │   │   └── viabtc-scanner.ts           # ViaBTC scanner
│   │   │
│   │   ├── treasury/                       # Treasury management
│   │   │   ├── index.ts                     # Module exports
│   │   │   ├── treasury-manager.ts         # Balance & UTxO management
│   │   │   └── wdk-client.ts               # Wallet Development Kit
│   │   │
│   │   └── voltage/                        # Voltage integration
│   │       ├── index.ts                     # Module exports
│   │       └── voltage-orchestrator.ts     # Voltage automation
│   │
│   ├── providers/                          # React context providers
│   │   ├── query-provider.tsx              # React Query
│   │   ├── theme-provider.tsx              # Theme context
│   │   ├── toast-provider.tsx              # Toast notifications
│   │   └── websocket-provider.tsx         # WebSocket context
│   │
│   ├── scripts/                            # CLI utilities
│   │   ├── deploy.ts                       # Deployment script
│   │   ├── seed.ts                         # Database seeding
│   │   └── start-agent.ts                  # Agent launcher
│   │
│   ├── styles/
│   │   └── globals.css                     # Global styles
│   │
│   └── types/                              # TypeScript definitions
│       ├── api.ts                          # API types & Zod schemas
│       ├── index.ts                        # Core type exports
│       └── mining.ts                       # Mining domain types
│
├── prisma/
│   └── schema.prisma                       # Database schema
│
├── public/                                 # Static assets
│
├── package.json                            # Dependencies
├── tsconfig.json                           # TypeScript config
├── next.config.js                         # Next.js config
├── tailwind.config.js                     # Tailwind CSS config
├── .env.example                           # Environment template
└── README.md                              # This file
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18.x or later
- **PostgreSQL** 14.x or later
- **Redis** 6.x or later
- **npm** or **yarn**

### Installation

1. **Clone the repository**

```bash
git clone <repository-url>
cd bob-hashrate-broker
```

2. **Install dependencies**

```bash
npm install
# or
yarn install
```

3. **Set up environment variables**

```bash
cp .env.example .env.local
# Edit .env.local with your configuration
```

4. **Set up the database**

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# (Optional) Seed database with initial data
npm run db:seed
```

### Running the Application

#### Development Mode

```bash
# Start the Next.js development server
npm run dev
```

The application will be available at `http://localhost:3000`

#### Start the Autonomous Agent

```bash
# Start the hashrate broker agent
npm run agent:start
```

#### Production Build

```bash
# Build the application
npm run build

# Start production server
npm run start
```

---

## ⚙️ Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `REDIS_URL` | Redis connection string | Yes |
| `NEXTAUTH_SECRET` | Secret for NextAuth.js | Yes |
| `NEXTAUTH_URL` | Application URL | Yes |
| `BINANCE_API_KEY` | Binance API key | For Binance |
| `BINANCE_API_SECRET` | Binance API secret | For Binance |
| `F2POOL_API_KEY` | F2Pool API key | For F2Pool |
| `VIABTC_API_KEY` | ViaBTC API key | For ViaBTC |
| `NICEHASH_API_KEY` | NiceHash API key | For NiceHash |
| `NICEHASH_API_SECRET` | NiceHash API secret | For NiceHash |
| `NICEHASH_ORG_ID` | NiceHash organization ID | For NiceHash |
| `LEDN_EMAIL` | LEDN account email | For LEDN |
| `LEDN_PASSWORD` | LEDN account password | For LEDN |
| `EMAIL_IMAP_HOST` | IMAP server for OTP | For LEDN |
| `EMAIL_IMAP_PORT` | IMAP server port | For LEDN |
| `EMAIL_IMAP_USER` | IMAP username | For LEDN |
| `EMAIL_IMAP_PASSWORD` | IMAP password | For LEDN |
| `WDK_PROVIDER_URL` | Wallet provider URL | For Treasury |
| `WDK_API_KEY` | Wallet API key | For Treasury |
| `VOLTAGE_API_KEY` | Voltage API key | For Voltage |
| `VOLTAGE_LINE_OF_CREDIT_ID` | Voltage credit line ID | For Voltage |
| `VOLTAGE_USD_WALLET_ID` | Voltage USD wallet ID | For Voltage |
| `VOLTAGE_NETWORK` | Voltage network (mainnet/testnet) | For Voltage |

### Configuration Files

#### Reinvestment Strategies

The system supports three pre-configured strategies defined in [`src/config/strategies.ts`](src/config/strategies.ts):

```typescript
// Conservative Strategy
{
  hashrateAllocationPct: 30,  // 30% to hashrate
  lednAllocationPct: 50,      // 50% to LEDN
  treasuryReservePct: 20       // 20% reserve
}

// Balanced Strategy (Default)
{
  hashrateAllocationPct: 50,  // 50% to hashrate
  lednAllocationPct: 40,      // 40% to LEDN
  treasuryReservePct: 10      // 10% reserve
}

// Aggressive Strategy
{
  hashrateAllocationPct: 80,  // 80% to hashrate
  lednAllocationPct: 10,     // 10% to LEDN
  treasuryReservePct: 10      // 10% reserve
}
```

---

## 📡 API Reference

### Mining Endpoints

#### POST `/api/mining/scan`

Scan all configured providers for available hashrate offers.

**Request:**
```json
{
  "algorithm": "SHA256",
  "limit": 100
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "offers": [
      {
        "id": "offer-123",
        "provider": "nicehash",
        "price": 0.0045,
        "amount": 100,
        "duration": 24,
        "algorithm": "SHA256"
      }
    ],
    "scannedAt": "2024-01-15T10:30:00Z"
  }
}
```

#### POST `/api/mining/execute`

Execute a mining order with a specific provider.

**Request:**
```json
{
  "provider": "nicehash",
  "offerId": "offer-123",
  "amount": 10,
  "duration": 24
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "orderId": "order-456",
    "status": "executing",
    "executedAt": "2024-01-15T10:35:00Z"
  }
}
```

#### GET `/api/mining/status`

Get the status of mining orders.

**Query Parameters:**
- `orderId` (optional): Specific order to check
- `status` (optional): Filter by status

**Response:**
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "orderId": "order-456",
        "provider": "nicehash",
        "status": "active",
        "startTime": "2024-01-15T10:35:00Z",
        "endTime": "2024-01-16T10:35:00Z",
        "hashrate": 10,
        "profitability": 0.0023
      }
    ]
  }
}
```

### Admin Endpoints

#### POST `/api/admin/[action]`

Execute admin actions. Available actions:
- `pause-agent`: Pause the autonomous agent
- `resume-agent`: Resume the autonomous agent
- `rebalance-treasury`: Rebalance treasury holdings
- `sync-providers`: Force sync with providers

**Request:**
```json
{
  "action": "pause-agent",
  "reason": "Maintenance window"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "action": "pause-agent",
    "executedAt": "2024-01-15T11:00:00Z"
  }
}
```

### Webhook Endpoints

#### POST `/api/webhooks/[provider]`

Receive webhook events from mining providers. The `[provider]` parameter accepts:
- `nicehash`
- `binance`
- `f2pool`
- `viabtc`
- `braiins`

**Request:**
```json
{
  "event": "order_completed",
  "orderId": "order-456",
  "timestamp": "2024-01-15T12:00:00Z",
  "signature": "abc123..."
}
```

---

## 🔌 Provider Integrations

### NiceHash

NiceHash is a hashpower marketplace that allows renting hashrate for various algorithms.

**Features:**
- Multi-algorithm support (SHA256, Ethash, etc.)
- Real-time hashrate pricing
- Automated order management

**Configuration:**
```env
NICEHASH_API_KEY=your_api_key
NICEHASH_API_SECRET=your_api_secret
NICEHASH_ORG_ID=your_org_id
```

**Scanner:** [`src/modules/scanner/nicehash-scanner.ts`](src/modules/scanner/nicehash-scanner.ts)
**Executor:** Custom executor based on [`src/modules/executor/base-executor.ts`](src/modules/executor/base-executor.ts)

### Binance Pool

Binance Pool offers combined PoW and PoS mining services.

**Features:**
- Low fees with BNB holdings
- Integrated with Binance ecosystem
- Real-time hashrate marketplace

**Configuration:**
```env
BINANCE_API_KEY=your_api_key
BINANCE_API_SECRET=your_api_secret
```

**Scanner:** [`src/modules/scanner/binance-scanner.ts`](src/modules/scanner/binance-scanner.ts)

### F2Pool

F2Pool is one of the largest mining pools with global reach.

**Features:**
- Multi-coin support
- PPS+ payment mode
- API-based management

**Configuration:**
```env
F2POOL_API_KEY=your_api_key
```

**Scanner:** [`src/modules/scanner/f2pool-scanner.ts`](src/modules/scanner/f2pool-scanner.ts)

### ViaBTC

ViaBTC provides mining pool services with competitive fees.

**Features:**
- Multiple payment schemes (PPS, PPLNS, SOLO)
- Low minimum payout
- API access

**Configuration:**
```env
VIABTC_API_KEY=your_api_key
```

**Scanner:** [`src/modules/scanner/viabtc-scanner.ts`](src/modules/scanner/viabtc-scanner.ts)

### Braiins

Braiins (Slush Pool) offers professional mining with Stratum V2 protocol.

**Features:**
- Stratum V2 protocol
- Transparent mining
- API access

**Scanner:** [`src/modules/scanner/braiins.ts`](src/modules/scanner/braiins.ts)
**Executor:** [`src/modules/executor/braiins-executor.ts`](src/modules/executor/braiins-executor.ts)

### Mining Rigs

Custom mining rig integration for self-hosted hardware.

**Features:**
- Direct API integration
- Custom hashrate monitoring
- Fleet management

**Scanner:** [`src/modules/scanner/mining-rigs-scanner.ts`](src/modules/scanner/mining-rigs-scanner.ts)

---

## 💰 Treasury Management

The Treasury module provides comprehensive Bitcoin and cryptocurrency management capabilities.

### UTxO Management

The system maintains optimized Unspent Transaction Outputs (UTxOs) for efficient fund management.

**Module:** [`src/modules/treasury/treasury-manager.ts`](src/modules/treasury/treasury-manager.ts)

**Features:**
- Automatic UTxO consolidation
- Fee estimation and optimization
- Multi-address support

### Multi-Signature Support

Enhanced security through multi-signature wallet integration.

**Implementation:**
- Configurable M-of-N signatures
- Hardware wallet integration via WDK
- Transaction approval workflows

### Lightning Network Integration

Bitcoin Lightning Network support for fast, low-cost transactions.

**Features:**
- Lightning invoice generation
- Payment routing optimization
- Channel management

### WDK Client

The Wallet Development Kit (WDK) client provides low-level wallet operations.

**Module:** [`src/modules/treasury/wdk-client.ts`](src/modules/treasury/wdk-client.ts)

**Configuration:**
```env
WDK_PROVIDER_URL=https://your-wallet-provider.com
WDK_API_KEY=your_api_key
```

---

## ⚡ Voltage Integration

Voltage provides cloud infrastructure for Bitcoin nodes and Lightning Network.

### Features

- **Cloud Nodes**: Managed Bitcoin and Lightning nodes
- **Line of Credit**: USD credit line for mining operations
- **Automated Billing**: Integration with treasury for automatic payments

### Configuration

```env
VOLTAGE_API_KEY=your_api_key
VOLTAGE_LINE_OF_CREDIT_ID=your_credit_id
VOLTAGE_USD_WALLET_ID=your_usd_wallet
VOLTAGE_NETWORK=testnet  # or mainnet
```

### Credit Management

The system monitors and manages Voltage line of credit:

```typescript
// Credit configuration (from src/config/voltage.ts)
{
  totalCreditLimitUsd: 10000,      // Configurable limit
  billingCycleDay: 1,              // Monthly billing cycle
  gracePeriodDays: 30               // Grace period for payments
}
```

**Module:** [`src/modules/voltage/voltage-orchestrator.ts`](src/modules/voltage/voltage-orchestrator.ts)

---

## 🏦 LEDN Integration

LEDN provides Bitcoin-backed loans and yield optimization services.

### Features

### Automated Deposits

The system automatically deposits funds to LEDN for yield generation.

**Automation:** [`src/modules/ledn/ledn-orchestrator.ts`](src/modules/ledn/ledn-orchestrator.ts)

### Automated Withdrawals

Intelligent withdrawal scheduling based on:
- Mining order requirements
- Market conditions
- Reinvestment strategy

### Playwright Automation

Browser automation for OTP handling and authentication flows.

**Module:** [`src/modules/ledn/playwright-automation.ts`](src/modules/ledn/playwright-automation.ts)

### Email Service

Automated extraction of OTP codes from email for secure login.

**Module:** [`src/modules/ledn/email-service.ts`](src/modules/ledn/email-service.ts)

### Configuration

```env
LEDN_EMAIL=your_email@example.com
LEDN_PASSWORD=your_password
EMAIL_IMAP_HOST=imap.example.com
EMAIL_IMAP_PORT=993
EMAIL_IMAP_USER=your_email
EMAIL_IMAP_PASSWORD=your_email_password
```

---

## 🔄 Reinvestment Strategies

The Reinvestment Engine automatically allocates profits according to configurable strategies.

### Strategy Engine

**Module:** [`src/modules/reinvestment/strategy-engine.ts`](src/modules/reinvestment/strategy-engine.ts)

### Available Strategies

#### Conservative Strategy

**Allocation:**
- 30% Hashrate purchases
- 50% LEDN yield
- 20% Treasury reserve

**Use Case:** Low-risk operations, capital preservation priority

#### Balanced Strategy (Default)

**Allocation:**
- 50% Hashrate purchases
- 40% LEDN yield
- 10% Treasury reserve

**Use Case:** Balanced growth and yield optimization

#### Aggressive Strategy

**Allocation:**
- 80% Hashrate purchases
- 10% LEDN yield
- 10% Treasury reserve

**Use Case:** Maximum hashrate accumulation, higher risk tolerance

### Dynamic Rebalancing

The strategy engine can dynamically adjust allocations based on:
- Current market hashrate prices
- LEDN yield rates
- Treasury balance
- Risk parameters

---

## 🔒 Security

### Authentication

The platform uses NextAuth.js for secure authentication.

**Configuration:** [`src/app/api/auth/[...nextauth]/route.ts`](src/app/api/auth/[...nextauth]/route.ts)

**Features:**
- Multiple authentication providers
- Session management
- JWT tokens

### TOTP Two-Factor Authentication

Time-based One-Time Password (TOTP) for enhanced account security.

**Module:** [`src/lib/totp.ts`](src/lib/totp.ts)

### Rate Limiting

API endpoints are protected with rate limiting to prevent abuse.

**Module:** [`src/middleware/rate-limit.ts`](src/middleware/rate-limit.ts)

### API Key Management

Secure API key handling for provider integrations:

- Encrypted storage
- Environment variable configuration
- Automatic key rotation support

### Additional Security Measures

- **Request Validation:** Zod schemas for all API inputs
- **Error Handling:** Centralized error handling middleware
- **Logging:** Comprehensive audit logging
- **Input Sanitization:** XSS and injection prevention

---

## 🛠️ Development

### Project Setup

1. **Clone and install**
```bash
git clone <repo-url>
cd bob-hashrate-broker
npm install
```

2. **Configure environment**
```bash
cp .env.example .env.local
# Edit with your configuration
```

3. **Initialize database**
```bash
npm run db:generate
npm run db:migrate
```

### Running Locally

```bash
# Development server with hot reload
npm run dev

# Start autonomous agent
npm run agent:start
```

### Database Setup

The project uses Prisma ORM with PostgreSQL.

**Schema Location:** [`prisma/schema.prisma`](prisma/schema.prisma)

**Commands:**
```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Seed database
npm run db:seed
```

### Building for Production

```bash
# Build the application
npm run build

# Type checking
npm run typecheck

# Linting
npm run lint
```

### Project Structure

The codebase follows a modular architecture:

- **Core Agent:** [`src/agents/hashrate-broker-agent.ts`](src/agents/hashrate-broker-agent.ts)
- **Modules:** Each provider/scanner/executor is isolated in [`src/modules/`](src/modules/)
- **API Routes:** Next.js App Router in [`src/app/api/`](src/app/api/)
- **Dashboard:** React components in [`src/app/dashboard/`](src/app/dashboard/)

---

## 🗺️ Roadmap

### Current Status: Production Ready

The BOB Hashrate Broker is actively used for production hashrate arbitrage operations.

### Completed Features

- [x] Multi-provider hashrate scanning
- [x] Automated order execution
- [x] Treasury management with UTxO optimization
- [x] LEDN integration with automated deposits/withdrawals
- [x] Voltage cloud integration
- [x] Reinvestment strategy engine
- [x] Real-time dashboard
- [x] NextAuth.js authentication
- [x] TOTP 2FA
- [x] Rate limiting
- [x] Comprehensive API

### Future Enhancements

- [ ] Additional provider integrations (MiningPoolHub, Poolin)
- [ ] Advanced AI-driven strategy optimization
- [ ] Mobile application
- [ ] Multi-wallet support
- [ ] Advanced reporting and analytics
- [ ] Institutional-grade reporting (SOC2 compliance)
- [ ] Dark pool integration

---

## 🤝 Contributing

We welcome contributions from the community. Please follow these guidelines:

### Getting Started

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Code Style

- Follow TypeScript best practices
- Use meaningful variable and function names
- Add JSDoc comments for public APIs
- Write unit tests for new features

### Commit Messages

Use conventional commit format:
- `feat:` New features
- `fix:` Bug fixes
- `docs:` Documentation changes
- `refactor:` Code refactoring
- `test:` Adding tests

### Reporting Issues

Please report bugs and feature requests through GitHub Issues.

---

## 📄 License

**Proprietary - All Rights Reserved**

This software is proprietary and confidential. Unauthorized copying, distribution, or use of this software, via any medium, is strictly prohibited.

Copyright © 2024 BOB Hashrate Broker. All rights reserved.

---

## 📞 Support

For enterprise support and inquiries, please contact the development team.

---

*Last Updated: March 2024*

# FileSure — Company Filings Intelligence

A client-side web application for parsing, auditing, and visualizing Indian company regulatory filings from structured JSON data. No data leaves your browser.

## Features

- **Executive Summary** — High-level snapshot of company incorporation, latest financials, and flagged data issues with a quick jump to the audit section.
- **Financials Chart** — Interactive revenue and profit visualization built with Recharts, supporting dynamic unit switching (Lakhs, Crores, INR).
- **Data Audit** — Highlights inconsistencies, unit mismatches, anomalies, and duplicate records discovered across filings.
- **Story Timeline** — Chronological narrative view of incorporation, financial filings, annual returns, and corporate events.
- **Filings Ledger** — Structured table of parsed filings with deduplication stats.
- **Custom JSON Support** — Upload or paste your own company filings JSON via the in-app modal, or reset back to the bundled synthetic sample (`Tarangini Packaging Private Limited`).

## Tech Stack

- **React 19** + **TypeScript**
- **Vite 6**
- **Tailwind CSS v4**
- **Recharts**
- **Lucide React**

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Type-check without emitting files
npm run typecheck

# Build for production
npm run build

# Preview the production build
npm run preview
```

## Project Structure

```text
.
├── ai-chats/
│   └── antigravity-chat.md   # Development conversation log
├── src/
│   ├── components/           # UI sections (Summary, Chart, Audit, Timeline, Ledger, Modal)
│   ├── data/
│   │   └── filings.json      # Bundled synthetic sample filings dataset
│   ├── lib/                  # JSON normalization, parsing, and formatting helpers
│   ├── types/                # TypeScript definitions for filings data
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── filings.json              # Root copy of the sample dataset
├── index.html
├── package.json
├── tsconfig*.json
└── vite.config.ts
```

## Sample Data Note

The bundled `filings.json` dataset (**Tarangini Packaging Private Limited**) is completely synthetic — the company and all figures are made up for demonstration purposes.

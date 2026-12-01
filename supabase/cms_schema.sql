-- CMS tables for the BOAT marketing website (/manage).
-- Run this in the same Supabase project used by your marketing website (alongside demo_bookings).

create table if not exists public.cms_features (
  id          text primary key,
  title       text not null,
  badge       text not null default 'Module',
  category    text not null default 'operations',
  keywords    text not null default '',
  summary     text not null,
  cta_pkg     text not null default '',
  cta_org     text not null default '',
  enabled     boolean not null default true,
  sort_order  integer not null default 100,
  updated_at  timestamptz not null default now()
);

create table if not exists public.cms_admin (
  id            integer primary key default 1 check (id = 1),
  username      text not null,
  password_hash text not null,
  updated_at    timestamptz not null default now()
);

-- Lock both tables down so only the server (service_role key) can read or write them.
alter table public.cms_features enable row level security;
alter table public.cms_admin enable row level security;

-- Seed default features (safe to re-run: existing admin edits are preserved).
insert into public.cms_features (id, title, badge, category, keywords, summary, cta_pkg, cta_org, enabled, sort_order)
values
  (
    'accounting',
    'Books, cash & profit reports',
    'Manage money',
    'finance',
    'accounting chart of accounts journal entries general ledger bank reconciliation trial balance income statement balance sheet cash flow profit loss budgeting',
    'Keep clean daily books without doing the maths by hand. Track money in, money out, bank balances, budgets, profit and loss, and balance sheets.',
    'Finance foundation',
    '',
    true,
    10
  ),
  (
    'purchases-expenses',
    'Purchases & daily expenses',
    'Control spending',
    'finance operations',
    'purchases expenses supplier bills buying procurement',
    'Record supplier bills and daily shop or office spending. Buying stock updates both your store shelves and your supplier balances.',
    'Finance foundation',
    '',
    true,
    20
  ),
  (
    'inventory-stock',
    'Stock & store control',
    'Control stock',
    'operations',
    'inventory stock balances adjustments barcodes store requisitions shelves',
    'Know what is left on the shelf at any hour. Scan barcodes, approve store requests, and adjust stock counts with a clear record.',
    'Sales and service',
    '',
    true,
    30
  ),
  (
    'sacco-mfi',
    'SACCO, MFI & VSLA savings and loans',
    'Run operations',
    'operations finance',
    'sacco microfinance vsla members borrowers savings fixed deposits teller till cashbook loans approvals disbursement collections arrears',
    'Manage member accounts, savings, fixed deposits, daily teller till cash, loan approvals, repayments, and overdue follow-ups in one place.',
    'SACCO or MFI core',
    'SACCO',
    true,
    40
  ),
  (
    'school-finance',
    'School fees & Vote Book',
    'Run operations',
    'operations finance',
    'school students parents classes fee structures bursaries invoices payments receipts balances petty cash vote book',
    'Bill term fees by class, apply bursaries, print parent receipts, see unpaid fee balances fast, and track petty cash and Vote Book spending.',
    'School finance',
    'School',
    true,
    50
  ),
  (
    'pos-hospitality-clinic',
    'Shop POS, hotel & clinic billing',
    'Run operations',
    'operations',
    'pos retail wholesale credit sales hotel front desk guests kitchen room service clinic pharmacy patients consultations lab',
    'Ring counter sales fast, track credit customers, manage hotel check-ins and kitchen orders, or connect clinic visits and pharmacy stock to billing.',
    'Sales and service',
    'Retail & wholesale',
    true,
    60
  ),
  (
    'manufacturing',
    'Production & factory costs',
    'Run operations',
    'operations',
    'manufacturing factory bills of materials bom work orders job cards quality production costing wip price lists',
    'Follow raw materials from the store through work orders, job cards, and quality checks so you know the true cost of every batch.',
    'Production operations',
    'Manufacturing',
    true,
    70
  ),
  (
    'cash-treasury',
    'Cash control & company assets',
    'Protect cash',
    'finance',
    'cash control till reconciliation treasury fixed assets',
    'Balance daily till cash without end-of-day panic, and keep track of petty cash, treasury funds, and fixed assets.',
    'Finance foundation',
    '',
    true,
    80
  ),
  (
    'payroll-staff',
    'Staff roles, payroll & training',
    'Support people',
    'people',
    'payroll staff permissions pin login roles boat academy training',
    'Give each worker a simple PIN and only the screens their job needs. Run staff payroll and train new hires step by step with BOAT Academy.',
    'Finance foundation',
    '',
    true,
    90
  ),
  (
    'integrations-admin',
    'Excel imports & multi-branch workspaces',
    'Manage branches',
    'connectivity',
    'csv excel import multi-organization branches accounting practice client workspace permissions',
    'Import existing lists from Excel or CSV, and oversee several branches or accounting clients separately from one login.',
    'Client & multi-organization',
    '',
    true,
    100
  ),
  (
    'compliance-efris',
    'Compliance & EFRIS',
    'Meet compliance',
    'compliance',
    'efris tax mapping fiscal receipts offline recovery validation reconciliation ura',
    'Configurable EFRIS settings, product and tax mapping, fiscal rules and receipts, offline recovery, adjustments, validation, and accounting reconciliation.',
    'Finance foundation',
    '',
    false,
    110
  ),
  (
    'communications',
    'Communications & self-service',
    'Serve members & customers',
    'people connectivity',
    'communications hub statements reminders notifications self-service member portal client channel',
    'Communications hub, statements, reminders, notifications, and customer, member, or client channels when enabled for your setup.',
    '',
    '',
    false,
    120
  ),
  (
    'boat-connect',
    'BOAT Connect, APIs & mobile-money connectors',
    'Connect systems',
    'connectivity',
    'boat connect api clients webhooks mobile money bank feed google sheets external accounting endpoints',
    'BOAT Connect API clients, webhooks, external accounting endpoints, Google Sheets mapping, and bank-feed or mobile-money connector designs.',
    'Client & multi-organization',
    '',
    false,
    130
  )
on conflict (id) do nothing;

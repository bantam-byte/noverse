CREATE TABLE IF NOT EXISTS registrations (
  id SERIAL PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  event_id INTEGER NOT NULL,
  event_title TEXT NOT NULL,
  option_key TEXT NOT NULL,
  sessions TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  instagram TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL,
  tier_label TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_active_email
  ON registrations (event_id, LOWER(email))
  WHERE LOWER(payment_status) <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_registrations_event_option
  ON registrations (event_id, option_key)
  WHERE LOWER(payment_status) <> 'cancelled';

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  reference TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  transaction_id_norm TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  event_id TEXT NOT NULL DEFAULT '',
  event_title TEXT NOT NULL DEFAULT '',
  sessions TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Payment submitted',
  whatsapp_status TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_active_tx_norm
  ON payments (transaction_id_norm)
  WHERE LOWER(status) <> 'rejected';

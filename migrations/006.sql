CREATE TABLE IF NOT EXISTS reservations(request TEXT PRIMARY KEY,slot TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS slot_lookup ON reservations(slot);

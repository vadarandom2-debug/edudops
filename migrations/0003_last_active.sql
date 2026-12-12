-- Where and when each account was last used, shown on the owner's admin screen.
-- Location is Cloudflare's approximate guess from the IP address (city, region, country); no other lookup service.
-- Replaced on every visit, and deleted with the account.
ALTER TABLE users ADD COLUMN last_active  TEXT;
ALTER TABLE users ADD COLUMN last_ip      TEXT;
ALTER TABLE users ADD COLUMN last_city    TEXT;
ALTER TABLE users ADD COLUMN last_region  TEXT;
ALTER TABLE users ADD COLUMN last_country TEXT;

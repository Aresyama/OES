-- Covering index for the composite foreign key conferences (id, logo_asset_id)
-- -> conference_assets (conference_id, id) (performance advisor 0001).
create index conferences_id_logo_asset_idx on public.conferences (id, logo_asset_id) where logo_asset_id is not null;

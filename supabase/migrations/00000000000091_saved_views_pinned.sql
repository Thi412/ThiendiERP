-- Migration 091: Saved Views need a `pinned` state distinct from
-- is_default/is_system (brief's own 4-group split: System/Pinned/
-- Shared/Mine — a user's own view can be pinned to the top of "Mine"
-- independent of whether it's shared).
alter table documents.saved_views add column pinned boolean not null default false;

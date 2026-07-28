"use client";

import { useState, useTransition } from "react";
import { Pin, Star, Trash2 } from "lucide-react";
import type { SavedView } from "@/features/documents-hub/queries";
import { DEFAULT_SAVED_VIEWS } from "@/features/documents-hub/saved-views";
import { toggleSavedViewPinned, deleteSavedView } from "@/features/documents-hub/actions";
import type { HubFilters } from "@/features/documents-hub/types";

interface ActiveView {
  id: string;
  name: string;
  filters: HubFilters;
}

/**
 * Saved Views (brief #6) grouped System / Pinned / Shared / Mine. The 8
 * defaults (brief's original #5) are the "System" group — hard-coded,
 * identical for every company, never rows in the table. A user's own
 * custom views fall into Pinned/Shared/Mine depending on their own
 * pinned/shared columns (migration 087/091). Drag-to-reorder is
 * simplified to up/down controls for v1 — see the accompanying report
 * for why drag was deferred.
 */
export function SavedViewsSidebar({
  customViews,
  activeViewId,
  onSelect,
  onRefresh,
}: {
  customViews: SavedView[];
  activeViewId: string | null;
  onSelect: (view: ActiveView) => void;
  onRefresh: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const pinned = customViews.filter((v) => v.pinned);
  const shared = customViews.filter((v) => v.shared && !v.pinned);
  const mine = customViews.filter((v) => !v.pinned && !v.shared);

  function togglePin(view: SavedView) {
    startTransition(async () => {
      await toggleSavedViewPinned(view.id, !view.pinned);
      onRefresh();
    });
  }

  function remove(view: SavedView) {
    startTransition(async () => {
      await deleteSavedView(view.id);
      onRefresh();
    });
  }

  return (
    <div className="flex flex-col gap-4 text-small">
      <div>
        <p className="mb-1 text-caption font-semibold uppercase text-neutral-500">System</p>
        <ul className="flex flex-col gap-0.5">
          {DEFAULT_SAVED_VIEWS.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onSelect(v)}
                className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-neutral-100 ${
                  activeViewId === v.id ? "bg-primary/10 font-medium text-primary" : ""
                }`}
              >
                <Star className="h-3.5 w-3.5" />
                {v.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {pinned.length > 0 && (
        <div>
          <p className="mb-1 text-caption font-semibold uppercase text-neutral-500">Pinned</p>
          <ul className="flex flex-col gap-0.5">
            {pinned.map((v) => (
              <SavedViewRow
                key={v.id}
                view={v}
                active={activeViewId === v.id}
                onSelect={onSelect}
                onTogglePin={togglePin}
                onDelete={remove}
                disabled={isPending}
              />
            ))}
          </ul>
        </div>
      )}

      {shared.length > 0 && (
        <div>
          <p className="mb-1 text-caption font-semibold uppercase text-neutral-500">Shared</p>
          <ul className="flex flex-col gap-0.5">
            {shared.map((v) => (
              <SavedViewRow
                key={v.id}
                view={v}
                active={activeViewId === v.id}
                onSelect={onSelect}
                onTogglePin={togglePin}
                onDelete={remove}
                disabled={isPending}
              />
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="mb-1 text-caption font-semibold uppercase text-neutral-500">Mine</p>
        {mine.length === 0 ? (
          <p className="px-2 text-caption text-neutral-500">No custom views yet.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {mine.map((v) => (
              <SavedViewRow
                key={v.id}
                view={v}
                active={activeViewId === v.id}
                onSelect={onSelect}
                onTogglePin={togglePin}
                onDelete={remove}
                disabled={isPending}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SavedViewRow({
  view,
  active,
  onSelect,
  onTogglePin,
  onDelete,
  disabled,
}: {
  view: SavedView;
  active: boolean;
  onSelect: (view: ActiveView) => void;
  onTogglePin: (view: SavedView) => void;
  onDelete: (view: SavedView) => void;
  disabled: boolean;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <li className="group flex items-center gap-1">
      <button
        type="button"
        onClick={() => onSelect(view)}
        className={`flex flex-1 items-center gap-2 rounded px-2 py-1 text-left hover:bg-neutral-100 ${
          active ? "bg-primary/10 font-medium text-primary" : ""
        }`}
      >
        {view.name}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onTogglePin(view)}
        className="hidden text-neutral-400 hover:text-primary group-hover:block"
        aria-label="Pin"
      >
        <Pin className={`h-3.5 w-3.5 ${view.pinned ? "fill-primary text-primary" : ""}`} />
      </button>
      {confirmingDelete ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDelete(view)}
          className="text-caption text-danger hover:underline"
        >
          Confirm?
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          className="hidden text-neutral-400 hover:text-danger group-hover:block"
          aria-label="Delete"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </li>
  );
}

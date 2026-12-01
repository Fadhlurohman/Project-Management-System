'use client';

import { useState } from 'react';

export type ActivityItem = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  } | null;
};

const ENTITY_TYPES = [
  'WORKSPACE',
  'WORKSPACE_MEMBER',
  'PROJECT',
  'PROJECT_MEMBER',
  'TASK',
  'COMMENT',
] as const;

export function ActivityLogClient({
  workspaceId,
  initialActivities,
  initialTotalPages,
}: {
  workspaceId: string;
  initialActivities: ActivityItem[];
  initialTotalPages: number;
}) {
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivities);
  const [entityType, setEntityType] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, initialTotalPages));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchActivities(nextPage: number, nextEntityType: string) {
    setError(null);
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: '20',
      });
      if (nextEntityType !== 'ALL') {
        params.set('entityType', nextEntityType);
      }

      const response = await fetch(
        `/api/workspaces/${workspaceId}/activities?${params.toString()}`,
      );
      const payload = (await response.json()) as {
        data?: {
          activities: ActivityItem[];
          pagination: { page: number; totalPages: number };
        };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Failed to load activity log');
        return;
      }

      setActivities(payload.data.activities);
      setPage(payload.data.pagination.page);
      setTotalPages(Math.max(1, payload.data.pagination.totalPages));
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <label htmlFor="entity-filter" className="text-sm font-medium text-zinc-700">
            Filter by type:
          </label>
          <select
            id="entity-filter"
            value={entityType}
            onChange={(e) => {
              const next = e.target.value;
              setEntityType(next);
              void fetchActivities(1, next);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          >
            <option value="ALL">All Activities</option>
            {ENTITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-600">
          <button
            type="button"
            disabled={isLoading || page <= 1}
            onClick={() => void fetchActivities(page - 1, entityType)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={isLoading || page >= totalPages}
            onClick={() => void fetchActivities(page + 1, entityType)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {isLoading ? (
          <p className="p-6 text-center text-sm text-zinc-500">Loading activities...</p>
        ) : activities.length === 0 ? (
          <p className="p-6 text-center text-sm text-zinc-500">
            No activities recorded yet.
          </p>
        ) : (
          activities.map((activity) => (
            <div
              key={activity.id}
              className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                    {activity.action}
                  </span>
                  <span className="text-sm font-medium text-zinc-900">
                    {activity.user?.name ?? 'System'}
                  </span>
                </div>
                <p className="text-sm text-zinc-700">{activity.description}</p>
              </div>

              <span className="shrink-0 text-xs text-zinc-400">
                {new Date(activity.createdAt).toLocaleString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

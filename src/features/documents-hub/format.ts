export function formatFileSize(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function entityHref(entityType: string, entityId: string): string | null {
  if (entityType === "education_enrollment") return `/education/${entityId}`;
  if (entityType === "immigration_case") return `/immigration/${entityId}`;
  return null;
}

export function entityTypeLabel(entityType: string): string {
  if (entityType === "education_enrollment") return "Student";
  if (entityType === "immigration_case") return "Immigration Case";
  return entityType;
}

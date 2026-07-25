import { getAIRoutingConfig } from "@/features/settings/ai-routing";
import { hasPermission } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/empty-state";
import { AIRoutingConfigForm } from "@/components/settings/ai-routing-config-form";

export default async function AIRoutingPage() {
  const canManage = await hasPermission("core.settings.manage");

  if (!canManage) {
    return (
      <EmptyState
        title="No access"
        description="You do not have core.settings.manage. Ask a CEO or Super Admin for access."
      />
    );
  }

  const config = await getAIRoutingConfig();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">AI Gateway Routing</h1>
        <p className="mt-1 text-body text-neutral-700">
          Maps a feature name to a default provider/model (SRS-019 §5). The AI Gateway reads this
          exact value at request time — no code change, no deploy.
        </p>
      </div>

      <AIRoutingConfigForm initialValue={JSON.stringify(config, null, 2)} />
    </div>
  );
}

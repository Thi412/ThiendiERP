import { CreateLeadForm } from "@/components/crm/create-lead-form";

export default function NewLeadPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-h1">New Lead</h1>
      <CreateLeadForm />
    </div>
  );
}

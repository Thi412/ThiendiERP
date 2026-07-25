import { CreateTemplateForm } from "@/components/settings/create-template-form";

export default function NewChecklistTemplatePage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-h1">New Checklist Template</h1>
      <CreateTemplateForm />
    </div>
  );
}

import Link from "next/link";
import { HELP_SECTIONS, ROLE_SUMMARY } from "@/features/help/content";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * In-app Help — a static reference page, one section per module, matching
 * exactly what's built today (features/help/content.ts). No database
 * queries; content is plain data so wording updates never touch this
 * component. Accessible to every authenticated user (no permission
 * gating) — this is documentation, not business data.
 */
export default function HelpPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Hướng dẫn sử dụng</h1>
        <p className="mt-1 text-body text-neutral-700">
          Tài liệu tham khảo nhanh cho từng mục trong hệ thống — vào khi nào, cách dùng, ai dùng.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Mục lục</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {HELP_SECTIONS.map((s) => (
              <Link
                key={s.id}
                href={`#${s.id}`}
                className="rounded-md border border-border px-3 py-1 text-small text-primary hover:bg-primary/5"
              >
                {s.title.split(" — ")[0]}
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tóm tắt theo vai trò</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ROLE_SUMMARY.map((r) => (
              <div key={r.role} className="rounded-md border border-border p-3">
                <p className="font-semibold">{r.role}</p>
                <p className="mt-1 text-small text-neutral-700">
                  <span className="font-medium">Dùng chính:</span> {r.main}
                </p>
                <p className="mt-1 text-small text-neutral-500">
                  <span className="font-medium">Thỉnh thoảng:</span> {r.occasional}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {HELP_SECTIONS.map((section) => (
        <Card key={section.id} id={section.id} className="scroll-mt-6">
          <CardHeader>
            <CardTitle>{section.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <p className="text-caption font-semibold uppercase text-neutral-500">Vào khi nào</p>
              <p className="text-small">{section.when}</p>
            </div>

            <div>
              <p className="text-caption font-semibold uppercase text-neutral-500">Cách dùng</p>
              <ol className="list-decimal space-y-1 pl-5 text-small">
                {section.how.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div>
              <p className="text-caption font-semibold uppercase text-neutral-500">Ai dùng</p>
              <p className="text-small">{section.who}</p>
            </div>

            {section.note && (
              <div className="rounded-md border border-warning/30 bg-warning/5 p-3">
                <p className="text-small font-medium text-warning">⚠️ Lưu ý</p>
                <p className="text-small">{section.note}</p>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

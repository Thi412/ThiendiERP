import type { ConsultantPerformance, StudentConversionMetrics } from "@/features/reports/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

export function ConsultantPerformanceTable({
  performance,
  userNames,
}: {
  performance: ConsultantPerformance[];
  userNames: Record<string, string>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Consultant Performance</CardTitle>
      </CardHeader>
      <CardContent>
        {performance.length === 0 ? (
          <p className="text-small text-neutral-500">No data yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Consultant</TableHead>
                <TableHead>Leads</TableHead>
                <TableHead>Opportunities</TableHead>
                <TableHead>Won</TableHead>
                <TableHead>Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {performance.map((p) => (
                <TableRow key={p.userId}>
                  <TableCell className="font-medium">{userNames[p.userId] ?? p.userId}</TableCell>
                  <TableCell>{p.leadCount}</TableCell>
                  <TableCell>{p.opportunityCount}</TableCell>
                  <TableCell>{p.wonCount}</TableCell>
                  <TableCell>{formatCurrency(p.totalRevenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export function StudentConversionCard({ metrics }: { metrics: StudentConversionMetrics }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Student Conversion</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-caption text-neutral-500">Total Opportunities</p>
            <p className="text-h2 font-semibold">{metrics.totalOpportunities}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Won</p>
            <p className="text-h2 font-semibold text-success">{metrics.wonOpportunities}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Students Enrolled</p>
            <p className="text-h2 font-semibold">{metrics.totalStudents}</p>
          </div>
          <div>
            <p className="text-caption text-neutral-500">Won -&gt; Student Rate</p>
            <p className="text-h2 font-semibold">{metrics.conversionRate.toFixed(0)}%</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

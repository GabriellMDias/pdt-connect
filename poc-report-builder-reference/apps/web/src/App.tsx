import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ConnectionsPage } from "./pages/ConnectionsPage";
import { DesignerPage } from "./pages/DesignerPage";
import { HomePage } from "./pages/HomePage";
import { NewReportPage } from "./pages/NewReportPage";
import { PreviewPage } from "./pages/PreviewPage";
import { ReportEditPage } from "./pages/ReportEditPage";
import { ReportsPage } from "./pages/ReportsPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="connections" element={<ConnectionsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/new" element={<NewReportPage />} />
        <Route path="reports/:id/edit" element={<ReportEditPage />} />
        <Route path="reports/:id/designer" element={<DesignerPage />} />
        <Route path="reports/:id/preview" element={<PreviewPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

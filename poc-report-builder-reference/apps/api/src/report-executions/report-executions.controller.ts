import { Body, Controller, Param, Post } from "@nestjs/common";
import { ExecuteReportDto } from "./dto/execute-report.dto";
import { ReportExecutionsService } from "./report-executions.service";

@Controller("reports/:reportId/preview")
export class ReportExecutionsController {
  constructor(private readonly reportExecutionsService: ReportExecutionsService) {}

  @Post()
  executeReport(@Param("reportId") reportId: string, @Body() dto: ExecuteReportDto) {
    return this.reportExecutionsService.executeReport(reportId, dto);
  }
}

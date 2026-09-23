import { Body, Controller, Post } from "@nestjs/common";
import { ReportSqlRequestDto } from "./dto/report-sql.dto";
import { ReportSqlService } from "./report-sql.service";

@Controller("reports/sql")
export class ReportSqlController {
  constructor(private readonly reportSqlService: ReportSqlService) {}

  @Post("validate")
  validateSql(@Body() dto: ReportSqlRequestDto) {
    return this.reportSqlService.validateSql(dto);
  }

  @Post("discover-fields")
  discoverFields(@Body() dto: ReportSqlRequestDto) {
    return this.reportSqlService.discoverFields(dto);
  }

  @Post("sample")
  sample(@Body() dto: ReportSqlRequestDto) {
    return this.reportSqlService.sample(dto);
  }
}

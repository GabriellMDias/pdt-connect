import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { CreateReportDto } from "./dto/create-report.dto";
import { ReportParameterOptionsDto } from "./dto/report-parameter-options.dto";
import { UpdateReportDto } from "./dto/update-report.dto";
import { UpdateReportVersionDto } from "./dto/update-report-version.dto";
import { ReportParameterOptionsService } from "./report-parameter-options.service";
import { ReportsService } from "./reports.service";

@Controller("reports")
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly parameterOptionsService: ReportParameterOptionsService
  ) {}

  @Get()
  findAll() {
    return this.reportsService.findAll();
  }

  @Get(":id/current-version")
  getCurrentVersion(@Param("id") id: string) {
    return this.reportsService.getCurrentVersion(id);
  }

  @Put(":id/current-version")
  updateCurrentVersion(@Param("id") id: string, @Body() dto: UpdateReportVersionDto) {
    return this.reportsService.updateCurrentVersion(id, dto);
  }

  @Post(":id/parameters/:parameterName/options")
  getParameterOptions(
    @Param("id") id: string,
    @Param("parameterName") parameterName: string,
    @Body() dto: ReportParameterOptionsDto
  ) {
    return this.parameterOptionsService.getOptions(id, parameterName, dto);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.reportsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateReportDto) {
    return this.reportsService.create(dto);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateReportDto) {
    return this.reportsService.update(id, dto);
  }

  @Put(":id")
  replace(@Param("id") id: string, @Body() dto: UpdateReportDto) {
    return this.reportsService.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.reportsService.remove(id);
  }
}

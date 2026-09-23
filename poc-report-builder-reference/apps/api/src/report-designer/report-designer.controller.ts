import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { DetectFieldsDto } from "./dto/detect-fields.dto";
import { UpdateDesignerDto } from "./dto/update-designer.dto";
import { ReportDesignerService } from "./report-designer.service";

@Controller("reports/:reportId/designer")
export class ReportDesignerController {
  constructor(private readonly reportDesignerService: ReportDesignerService) {}

  @Get()
  getDesignerState(@Param("reportId") reportId: string) {
    return this.reportDesignerService.getDesignerState(reportId);
  }

  @Patch()
  updateDesignerState(@Param("reportId") reportId: string, @Body() dto: UpdateDesignerDto) {
    return this.reportDesignerService.updateDesignerState(reportId, dto);
  }

  @Post("detect-fields")
  detectFields(@Param("reportId") reportId: string, @Body() dto: DetectFieldsDto) {
    return this.reportDesignerService.detectFields(reportId, dto);
  }
}

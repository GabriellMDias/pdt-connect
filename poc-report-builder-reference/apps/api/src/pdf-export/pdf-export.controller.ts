import { Body, Controller, Param, Post, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { ExportPdfDto } from "./dto/export-pdf.dto";
import { PdfExportService } from "./pdf-export.service";

@Controller("reports/:reportId/export")
export class PdfExportController {
  constructor(private readonly pdfExportService: PdfExportService) {}

  @Post("pdf")
  async exportPdf(
    @Param("reportId") reportId: string,
    @Body() dto: ExportPdfDto,
    @Res({ passthrough: true }) response: Response
  ) {
    const pdf = await this.pdfExportService.exportReport(reportId, dto);
    response.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.fileName}"`
    });

    return new StreamableFile(pdf.buffer);
  }
}

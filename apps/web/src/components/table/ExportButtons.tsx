import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import { IconButton } from "../crud/primitives";
import excelSvg from "./exportTableToExcel/excel.svg?raw";

const excelSvgMarkup = excelSvg.replace(
  /<svg\b[^>]*>/,
  '<svg viewBox="128 128 784 784" xmlns="http://www.w3.org/2000/svg" focusable="false" style="position:absolute;left:50%;top:50%;width:1.5rem;height:1.5rem;transform:translate(-50%,-50%);fill:currentColor;overflow:visible;">',
);

type Props = {
  onExcel?: () => void;
  onPDF?: () => void;
  disabled?: boolean;
  excelDisabled?: boolean;
  pdfDisabled?: boolean;
  className?: string;
  excelTitle?: string;
  pdfTitle?: string;
};

export default function ExportButtons({
  onExcel,
  onPDF,
  disabled = false,
  excelDisabled = false,
  pdfDisabled = false,
  className = "",
  excelTitle = "Exportar Excel (.xlsx)",
  pdfTitle = "Exportar PDF (.pdf)",
}: Props) {
  if (!onExcel && !onPDF) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {onExcel && (
        <IconButton
          onClick={onExcel}
          title={excelTitle}
          disabled={disabled || excelDisabled}
        >
          <ExcelSvgIcon />
        </IconButton>
      )}
      {onPDF && (
        <IconButton
          onClick={onPDF}
          title={pdfTitle}
          disabled={disabled || pdfDisabled}
        >
          <PictureAsPdfIcon />
        </IconButton>
      )}
    </div>
  );
}

function ExcelSvgIcon() {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-visible text-current [&_*]:fill-current"
      dangerouslySetInnerHTML={{ __html: excelSvgMarkup }}
    />
  );
}

import { exportTableToExcel } from './exportTableToExcel'
import ExportButtons from '../ExportButtons'

export const ExportToExcelButton = ({
  tableId,
  fileName,
  className = '',
}: {
  tableId: string
  fileName: string
  className?: string
}) => {
  return (
    <ExportButtons
      className={className}
      onExcel={() => exportTableToExcel(tableId, fileName)}
      excelTitle="Exportar para Excel"
    />
  )
}

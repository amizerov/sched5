param(
  [string]$ReportDate = '2026-10-02'
)

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$reportsDir = Join-Path $projectRoot 'reports'
$publicDir = Join-Path $projectRoot 'public\report\data'
$detailsBaseName = "faculty_rooms_$ReportDate"
$summaryBaseName = "faculty_room_summary_$ReportDate"
$detailsCsvPath = Join-Path $reportsDir "$detailsBaseName.csv"
$summaryCsvPath = Join-Path $reportsDir "$summaryBaseName.csv"
$detailsXlsxPath = Join-Path $reportsDir "$detailsBaseName.xlsx"
$summaryXlsxPath = Join-Path $reportsDir "$summaryBaseName.xlsx"
$detailsPublicPath = Join-Path $publicDir "$detailsBaseName.xlsx"
$summaryPublicPath = Join-Path $publicDir "$summaryBaseName.xlsx"

$detailsRows = @(Import-Csv -LiteralPath $detailsCsvPath -Delimiter ';' -Encoding UTF8)
$summaryRows = @(Import-Csv -LiteralPath $summaryCsvPath -Delimiter ';' -Encoding UTF8)
$ruCulture = [Globalization.CultureInfo]::GetCultureInfo('ru-RU')

function Convert-Integer([string]$value) {
  if ([string]::IsNullOrWhiteSpace($value)) { return $null }
  return [int]$value
}

function Convert-Decimal([string]$value) {
  if ([string]::IsNullOrWhiteSpace($value)) { return $null }
  return [double]::Parse($value, $ruCulture)
}

function Find-Workbook($excel, [string]$fullPath) {
  foreach ($workbook in $excel.Workbooks) {
    if ([string]::Equals($workbook.FullName, $fullPath, [StringComparison]::OrdinalIgnoreCase)) {
      return $workbook
    }
  }
  return $null
}

function Get-OrCreate-Workbook($excel, [string]$fullPath) {
  $workbook = Find-Workbook $excel $fullPath
  if ($null -ne $workbook) { return $workbook }

  if (Test-Path -LiteralPath $fullPath) {
    $openedWorkbook = $excel.Workbooks.Open($fullPath)
    if ($openedWorkbook.ReadOnly) {
      [void]$openedWorkbook.Close($false)
      throw "Книга открыта только для чтения: $fullPath"
    }
    return $openedWorkbook
  }

  $workbook = $excel.Workbooks.Add()
  $workbook.SaveAs($fullPath, 51)
  return $workbook
}

function Reset-Worksheet($workbook, [string]$sheetName) {
  $worksheet = $workbook.Worksheets.Item(1)
  $worksheet.Name = $sheetName

  while ($workbook.Worksheets.Count -gt 1) {
    [void]$workbook.Worksheets.Item($workbook.Worksheets.Count).Delete()
  }

  while ($worksheet.ListObjects.Count -gt 0) {
    [void]$worksheet.ListObjects.Item(1).Unlist()
  }

  [void]$worksheet.Cells.Clear()
  return $worksheet
}

function Write-WorksheetData($worksheet, [string[]]$headers, [object[,]]$data, [int]$rowCount) {
  $columnCount = $headers.Count
  $headerData = New-Object 'object[,]' 1, $columnCount
  for ($column = 0; $column -lt $columnCount; $column++) {
    $headerData[0, $column] = $headers[$column]
  }

  $headerRange = $worksheet.Range($worksheet.Cells.Item(1, 1), $worksheet.Cells.Item(1, $columnCount))
  $headerRange.Value2 = $headerData

  if ($rowCount -gt 0) {
    $dataRange = $worksheet.Range($worksheet.Cells.Item(2, 1), $worksheet.Cells.Item($rowCount + 1, $columnCount))
    $dataRange.Value2 = $data
  }

  $usedRange = $worksheet.Range($worksheet.Cells.Item(1, 1), $worksheet.Cells.Item($rowCount + 1, $columnCount))
  $table = $worksheet.ListObjects.Add(1, $usedRange, $null, 1)
  $table.Name = "ReportTable_$($worksheet.Index)"
  $table.TableStyle = 'TableStyleMedium2'
  $headerRange.WrapText = $true
  $headerRange.RowHeight = 32
  $usedRange.VerticalAlignment = -4108
  $usedRange.Borders.Color = 14277081

  $worksheet.Activate()
  $window = $worksheet.Application.ActiveWindow
  $window.FreezePanes = $false
  $window.SplitColumn = 0
  $window.SplitRow = 1
  $window.FreezePanes = $true
  $window.Zoom = 90
}

function Save-Workbook($workbook, [string]$publicPath) {
  $workbook.Save()
  if (Test-Path -LiteralPath $publicPath) {
    Remove-Item -LiteralPath $publicPath -Force
  }
  $workbook.SaveCopyAs($publicPath)
}

New-Item -ItemType Directory -Path $publicDir -Force | Out-Null

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
try {
  $excel.DisplayAlerts = $false
  $excel.ScreenUpdating = $false

  Write-Host 'Формирование детальной книги...'
  $detailsWorkbook = Get-OrCreate-Workbook $excel $detailsXlsxPath
  $detailsSheet = Reset-Worksheet $detailsWorkbook 'Аудитории'
  $detailsHeaders = @('ID факультета', 'Факультет', 'Кампус', 'Корпус', 'Адрес', 'ID аудитории', 'Номер', 'Название', 'Число мест', 'Площадь, м²')
  $detailsData = New-Object 'object[,]' $detailsRows.Count, $detailsHeaders.Count

  for ($row = 0; $row -lt $detailsRows.Count; $row++) {
    $source = $detailsRows[$row]
    $detailsData[$row, 0] = Convert-Integer $source.'ID факультета'
    $detailsData[$row, 1] = $source.'Факультет'
    $detailsData[$row, 2] = $source.'Кампус'
    $detailsData[$row, 3] = $source.'Корпус'
    $detailsData[$row, 4] = $source.'Адрес'
    $detailsData[$row, 5] = Convert-Integer $source.'ID аудитории'
    $detailsData[$row, 6] = [string]$source.'Номер'
    $detailsData[$row, 7] = $source.'Название'
    $detailsData[$row, 8] = Convert-Integer $source.'Число мест'
    $detailsData[$row, 9] = Convert-Decimal $source.'Площадь, м²'
  }

  $detailsLastRow = $detailsRows.Count + 1
  $detailsSheet.Range("G2:G$detailsLastRow").NumberFormat = '@'
  Write-WorksheetData $detailsSheet $detailsHeaders $detailsData $detailsRows.Count
  $detailsSheet.Columns.Item(1).ColumnWidth = 13
  $detailsSheet.Columns.Item(2).ColumnWidth = 38
  $detailsSheet.Columns.Item(3).ColumnWidth = 22
  $detailsSheet.Columns.Item(4).ColumnWidth = 34
  $detailsSheet.Columns.Item(5).ColumnWidth = 48
  $detailsSheet.Columns.Item(6).ColumnWidth = 13
  $detailsSheet.Columns.Item(7).ColumnWidth = 16
  $detailsSheet.Columns.Item(8).ColumnWidth = 28
  $detailsSheet.Columns.Item(9).ColumnWidth = 13
  $detailsSheet.Columns.Item(10).ColumnWidth = 15
  $detailsSheet.Range("J2:J$detailsLastRow").NumberFormatLocal = '0,00'
  Save-Workbook $detailsWorkbook $detailsPublicPath

  Write-Host 'Формирование сводной книги...'
  $summaryWorkbook = Get-OrCreate-Workbook $excel $summaryXlsxPath
  $summarySheet = Reset-Worksheet $summaryWorkbook 'Сводка'
  $summaryHeaders = @('ID факультета', 'Факультет', 'Аудиторий', 'С числом мест', 'Без числа мест', 'Всего мест', 'С площадью', 'Без площади', 'Общая площадь, м²')
  $summaryData = New-Object 'object[,]' $summaryRows.Count, $summaryHeaders.Count

  for ($row = 0; $row -lt $summaryRows.Count; $row++) {
    $source = $summaryRows[$row]
    $summaryData[$row, 0] = Convert-Integer $source.'ID факультета'
    $summaryData[$row, 1] = $source.'Факультет'
    $summaryData[$row, 2] = Convert-Integer $source.'Аудиторий'
    $summaryData[$row, 3] = Convert-Integer $source.'С числом мест'
    $summaryData[$row, 4] = Convert-Integer $source.'Без числа мест'
    $summaryData[$row, 5] = Convert-Integer $source.'Всего мест'
    $summaryData[$row, 6] = Convert-Integer $source.'С площадью'
    $summaryData[$row, 7] = Convert-Integer $source.'Без площади'
    $summaryData[$row, 8] = Convert-Decimal $source.'Общая площадь, м²'
  }

  Write-WorksheetData $summarySheet $summaryHeaders $summaryData $summaryRows.Count
  $summarySheet.Columns.Item(1).ColumnWidth = 13
  $summarySheet.Columns.Item(2).ColumnWidth = 56
  for ($column = 3; $column -le 8; $column++) {
    $summarySheet.Columns.Item($column).ColumnWidth = 15
  }
  $summarySheet.Columns.Item(9).ColumnWidth = 22
  $summaryLastRow = $summaryRows.Count + 1
  $summarySheet.Range("I2:I$summaryLastRow").NumberFormatLocal = '0,00'
  $totalRow = $summaryRows.Count
  $summarySheet.Range($summarySheet.Cells.Item($totalRow, 1), $summarySheet.Cells.Item($totalRow + 1, 9)).Font.Bold = $true
  Save-Workbook $summaryWorkbook $summaryPublicPath
  Write-Host 'Книги сохранены.'

  $detailsSheet.Activate()
  $excel.ScreenUpdating = $true
  $excel.DisplayAlerts = $true

  [PSCustomObject]@{
    DetailsWorkbook = $detailsXlsxPath
    DetailsRows = $detailsRows.Count
    SummaryWorkbook = $summaryXlsxPath
    SummaryRows = $summaryRows.Count
    PublicDirectory = $publicDir
  } | Format-List
} finally {
  $excel.ScreenUpdating = $true
  $excel.DisplayAlerts = $true
  $excel.Quit()
  foreach ($comObject in @($detailsSheet, $detailsWorkbook, $summarySheet, $summaryWorkbook, $excel)) {
    if ($null -ne $comObject -and [Runtime.InteropServices.Marshal]::IsComObject($comObject)) {
      [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($comObject)
    }
  }
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}

const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const sql = require('mssql')

function loadEnv() {
  const envPath = path.join(process.cwd(), '.env')
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const separator = line.indexOf('=')
    if (separator <= 0 || line.trimStart().startsWith('#')) continue
    const key = line.slice(0, separator).trim()
    let value = line.slice(separator + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] == null) process.env[key] = value
  }
}

function parseArgs(argv) {
  const result = { force: false }
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (token === '--force') {
      result.force = true
      continue
    }
    if (!token.startsWith('--')) throw new Error(`Неизвестный аргумент: ${token}`)
    const value = argv[index + 1]
    if (value == null || value.startsWith('--')) throw new Error(`Не задано значение ${token}`)
    result[token.slice(2)] = value
    index += 1
  }

  const nfirm = Number(result.nfirm)
  const planId = Number(result.plan)
  if (!Number.isInteger(nfirm) || nfirm <= 0) throw new Error('--nfirm должен быть положительным целым числом')
  if (!Number.isInteger(planId) || planId <= 0) throw new Error('--plan должен быть положительным целым числом')

  return {
    nfirm,
    planId,
    output: result.output ? path.resolve(result.output) : null,
    force: result.force,
  }
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function formatValue(value) {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (Buffer.isBuffer(value)) return value.toString('base64')
  return String(value)
}

function renderRows(rootElement, rowElement, rows) {
  const lines = ['<?xml version="1.0" encoding="utf-8"?>', `<${rootElement}>`]
  for (const row of rows) {
    lines.push(`  <${rowElement}>`)
    for (const [name, value] of Object.entries(row)) {
      lines.push(`    <${name}>${escapeXml(formatValue(value))}</${name}>`)
    }
    lines.push(`  </${rowElement}>`)
  }
  lines.push(`</${rootElement}>`, '')
  return lines.join('\n')
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex')
}

function readExportSql() {
  const source = fs.readFileSync(path.join(process.cwd(), 'sql', 'export_work_plan_full.sql'), 'utf8')
  return source.replace(
    /-- TEST_PARAMS_BEGIN[\s\S]*?-- TEST_PARAMS_END/,
    '-- test parameters are supplied by mssql',
  )
}

function ensureOutputDirectory(outputPath, force) {
  if (!fs.existsSync(outputPath)) {
    fs.mkdirSync(outputPath, { recursive: true })
    return
  }

  const existing = fs.readdirSync(outputPath)
  if (existing.length > 0 && !force) {
    throw new Error(`Каталог не пуст: ${outputPath}. Для перезаписи файлов укажите --force.`)
  }
}

function defaultOutputPath(nfirm, planId) {
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  return path.join(process.cwd(), 'reports', `work-plan-${nfirm}-${planId}-${timestamp}`)
}

function renderManifest({ packageId, exportedAt, plan, files }) {
  const planAttributes = {
    NFirm: plan.Nfirm,
    PlanId: plan.PrK_Plan,
    Name: plan.Name_Plan,
    EnglishName: plan.Engl_Name_Plan,
    PlanTypeId: plan.Fk_Type,
    PlanTypeName: plan.Type_Name,
    EducationFormId: plan.Fk_Form_Educ,
    EducationFormName: plan.Name_Form_Educ,
    StandardId: plan.FK_Standart,
    StandardName: plan.Name_Standart,
    PlanYear: plan.God,
    SourceUnitName: plan.Source_Unit_Name,
    SourceUnitMinutes: plan.Source_Unit_Minutes,
    IsClosed: plan.Plan_Closed,
  }
  const attrs = Object.entries(planAttributes)
    .filter(([, value]) => value != null)
    .map(([name, value]) => `${name}="${escapeXml(formatValue(value))}"`)
    .join(' ')

  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<WorkPlanExport FormatVersion="1.0" PackageId="${packageId}" ExportedAt="${exportedAt}" ExportMode="FullSnapshot">`,
    '  <Source System="NewStud" Exporter="sched5/scripts/export-work-plan-xml.js"/>',
    `  <Plan ${attrs}/>`,
    '  <Files>',
  ]
  for (const file of files) {
    lines.push(
      `    <File Kind="${file.kind}" Name="${escapeXml(file.fileName)}" Root="${file.rootElement}" Row="${file.rowElement}" RowCount="${file.rowCount}" Sha256="${file.hash}"/>`,
    )
  }
  lines.push('  </Files>', '</WorkPlanExport>', '')
  return lines.join('\n')
}

async function main() {
  loadEnv()
  const args = parseArgs(process.argv.slice(2))
  const outputPath = args.output || defaultOutputPath(args.nfirm, args.planId)

  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME || 'NewStud',
    connectionTimeout: 30000,
    requestTimeout: 180000,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
  }).connect()

  try {
    const result = await pool.request()
      .input('NFirm', sql.Int, args.nfirm)
      .input('PlanID', sql.Int, args.planId)
      .query(readExportSql())

    const definitions = [
      ['plan', '0_Plan.xml', 'ListPlan', 'Plan'],
      ['subject_name', '1_Subject_NameL.xml', 'ListSubject', 'Subject'],
      ['subject_order', '2_Subject_Name_Order.xml', 'ListSubjectOrder', 'SubjectOrder'],
      ['graph', '3_Graph.xml', 'ListGraph', 'Graph'],
      ['comp_term', '4_Comp_Term.xml', 'ListComp_Term', 'Comp_Term'],
      ['comp_account', '5_Comp_Account.xml', 'ListComp_Account', 'Comp_Account'],
      ['sub_plan', '6_Sub_Plan.xml', 'ListSub_Plan', 'Sub_Plan'],
      ['plan_year_enter', '7_Plan_Year_Enter.xml', 'ListPlan_Year_Enter', 'Plan_Year_Enter'],
      ['num_week', '8_Num_Week.xml', 'ListNum_Week', 'Num_Week'],
      ['bloc', '9_Bloc.xml', 'ListBloc', 'Bloc'],
      ['educ_account', '10_Educ_Account.xml', 'ListEduc_Account', 'Educ_Account'],
      ['educ_stage', '11_Educ_Stage.xml', 'ListEduc_Stage', 'Educ_Stage'],
      ['spec_treat', '12_Spec_Treat.xml', 'ListSpec_Treat', 'Spec_Treat'],
      ['sub_plan_spec', '13_Sub_Plan_Spec.xml', 'ListSub_Plan_Spec', 'Sub_Plan_Spec'],
      ['special_sub_plan', '14_Special_Sub_Plan.xml', 'ListSpecial_Sub_Plan', 'Special_Sub_Plan'],
      ['term_grad', '15_Term_Grad.xml', 'ListTerm_Grad', 'Term_Grad'],
    ]

    if (result.recordsets.length !== definitions.length) {
      throw new Error(`Ожидалось ${definitions.length} наборов данных, получено ${result.recordsets.length}`)
    }
    if (result.recordsets[0].length !== 1) {
      throw new Error(`Ожидалась одна строка Educ_Plan, получено ${result.recordsets[0].length}`)
    }

    ensureOutputDirectory(outputPath, args.force)

    const files = definitions.map(([kind, fileName, rootElement, rowElement], index) => {
      const rows = result.recordsets[index]
      const content = renderRows(rootElement, rowElement, rows)
      fs.writeFileSync(path.join(outputPath, fileName), content, 'utf8')
      return {
        kind,
        fileName,
        rootElement,
        rowElement,
        rowCount: rows.length,
        hash: sha256(content),
      }
    })

    const manifest = renderManifest({
      packageId: crypto.randomUUID(),
      exportedAt: new Date().toISOString(),
      plan: result.recordsets[0][0],
      files,
    })
    fs.writeFileSync(path.join(outputPath, 'manifest.xml'), manifest, 'utf8')

    console.log(`Выгрузка создана: ${outputPath}`)
    for (const file of files) console.log(`${file.fileName}: ${file.rowCount} строк, sha256=${file.hash}`)
    console.log('manifest.xml: создан')
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})

import sql from 'mssql';

const config: sql.config = {
  user: process.env.DB_USER!,
  password: process.env.DB_PASS!,
  server: process.env.DB_SERVER!,
  database: process.env.DB_NAME!,
  connectionTimeout: 30000, // 30 секунд для подключения
  requestTimeout: 60000, // 60 секунд для выполнения запросов
  options: {
    encrypt: false, // для локальной БД обычно false
    trustServerCertificate: true,
    useUTC: false, // не использовать UTC для дат
  },
};

let pool: sql.ConnectionPool | null = null;
let msuSchedPool: sql.ConnectionPool | null = null;
let schedTmpPool: sql.ConnectionPool | null = null;

export async function getDbPool() {
  if (!pool) {
    pool = await sql.connect(config);
  }
  return pool;
}

export async function getMsuSchedDbPool() {
  if (!msuSchedPool) {
    msuSchedPool = await new sql.ConnectionPool({
      ...config,
      database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    }).connect();
  }
  return msuSchedPool;
}

export async function getSchedTmpDbPool() {
  if (!schedTmpPool) {
    schedTmpPool = await new sql.ConnectionPool({
      ...config,
      database: process.env.SCHED_TMP_DB_NAME || 'sched_tmp',
    }).connect();
  }
  return schedTmpPool;
}

export { sql };

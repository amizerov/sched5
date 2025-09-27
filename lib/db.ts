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
  },
};

let pool: sql.ConnectionPool | null = null;

export async function getDbPool() {
  if (!pool) {
    pool = await sql.connect(config);
  }
  return pool;
}

export { sql };
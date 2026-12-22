// Opens the read-only database connections. Credentials are resolved in
// lib/credentials.mjs and never leave this module.
import { MongoClient } from 'mongodb';
import mysql from 'mysql2/promise';
import { resolveMongoUri, resolveMysqlLogin } from './credentials.mjs';

/** Returns { client, db, source }. The caller closes `client`. */
export async function connectMongo(env, deps = {}) {
  const { uri, source } = await resolveMongoUri(env, deps);
  const client = new MongoClient(uri, {
    readPreference: 'secondaryPreferred',
    serverSelectionTimeoutMS: 15_000,
    appName: 'investigate-skill',
  });
  try {
    await client.connect();
  } catch (err) {
    await client.close().catch(() => {});
    throw err;
  }
  // The URI may carry no database name; the default `test` is not authorized.
  return { client, db: client.db(env.mongo.db), source };
}

// The server itself stops a SELECT after this long, even if this process is gone.
const MYSQL_MAX_EXECUTION_MS = 30_000;

/**
 * Returns a connection whose session refuses writes; `connection.credential_source`
 * says where the login came from. The caller ends it.
 */
export async function connectMysql(env, deps = {}) {
  const createConnection = deps.createConnection ?? mysql.createConnection;
  const login = await resolveMysqlLogin(env, deps);

  const connection = await createConnection({
    host: login.host,
    port: login.port,
    user: login.user,
    password: login.password,
    database: login.database,
    multipleStatements: false,
    connectTimeout: 15_000,
    dateStrings: true,
  });
  try {
    // Belt and braces: the server refuses writes for the rest of this session.
    await connection.query('SET SESSION TRANSACTION READ ONLY');
    await connection.query(`SET SESSION max_execution_time = ${MYSQL_MAX_EXECUTION_MS}`);
  } catch (err) {
    // Never hand back a connection that is not locked down.
    await connection.end().catch(() => {});
    throw err;
  }
  connection.credential_source = login.source;
  return connection;
}

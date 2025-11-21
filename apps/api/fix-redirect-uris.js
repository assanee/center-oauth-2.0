const { Client } = require('pg');

async function fixRedirectUris() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'postgres',
    database: 'center_oauth'
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // First, check current data
    const current = await client.query(
      'SELECT "clientId", "redirectUris", pg_typeof("redirectUris") as type FROM oauth_clients WHERE "clientId" = $1',
      ['demo-server-client']
    );

    console.log('Current data:');
    console.log('clientId:', current.rows[0].clientId);
    console.log('redirectUris type:', current.rows[0].type);
    console.log('redirectUris raw:', current.rows[0].redirectUris);

    // Update the redirectUris to proper array format
    const updateResult = await client.query(`
      UPDATE oauth_clients
      SET "redirectUris" = $1
      WHERE "clientId" = 'demo-server-client'
      RETURNING "clientId", "redirectUris"
    `, [['http://localhost:3000/auth/callback', 'http://localhost:4000/auth/callback', 'https://oauth.pstmn.io/v1/callback']]);

    console.log('\nUpdated data:');
    console.log('clientId:', updateResult.rows[0].clientId);
    console.log('redirectUris:', updateResult.rows[0].redirectUris);

    // Verify the update worked
    const verify = await client.query(
      'SELECT "clientId", "redirectUris", pg_typeof("redirectUris") as type FROM oauth_clients WHERE "clientId" = $1',
      ['demo-server-client']
    );

    console.log('\nVerification:');
    console.log('clientId:', verify.rows[0].clientId);
    console.log('redirectUris type:', verify.rows[0].type);
    console.log('redirectUris value:', verify.rows[0].redirectUris);
    console.log('Is array?', Array.isArray(verify.rows[0].redirectUris));

    // Test includes functionality
    const testUri = 'http://localhost:4000/auth/callback';
    const includes = verify.rows[0].redirectUris.includes(testUri);
    console.log(`\nTesting includes('${testUri}'):`, includes);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

fixRedirectUris();
const { Client } = require('pg');

async function debugClient() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'postgres',
    database: 'center_oauth'
  });

  try {
    await client.connect();

    const result = await client.query(
      'SELECT "clientId", "redirectUris", pg_typeof("redirectUris") as type FROM oauth_clients WHERE "clientId" = $1',
      ['demo-server-client']
    );

    console.log('Raw database result:');
    console.log('clientId:', result.rows[0].clientId);
    console.log('redirectUris type:', result.rows[0].type);
    console.log('redirectUris raw:', result.rows[0].redirectUris);
    console.log('redirectUris parsed:', JSON.stringify(result.rows[0].redirectUris, null, 2));

    // Test includes
    const redirectUris = result.rows[0].redirectUris;
    const testUri = 'http://localhost:4000/auth/callback';

    console.log('\nTesting includes:');
    console.log('Is array?', Array.isArray(redirectUris));
    console.log('Type:', typeof redirectUris);
    console.log('Looking for:', testUri);
    console.log('Direct includes:', redirectUris.includes && redirectUris.includes(testUri));

    if (typeof redirectUris === 'string') {
      try {
        const parsed = JSON.parse(redirectUris);
        console.log('Parsed as JSON:', parsed);
        console.log('Parsed includes:', parsed.includes(testUri));
      } catch (e) {
        console.log('Failed to parse as JSON');
      }
    }

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

debugClient();
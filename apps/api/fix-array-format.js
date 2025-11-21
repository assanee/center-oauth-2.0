const { Client } = require('pg');

async function fixArrayFormat() {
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

    // First, check current data format
    const current = await client.query(`
      SELECT
        "clientId",
        "grantTypes",
        "redirectUris",
        "allowedScopes",
        "defaultScopes",
        pg_typeof("grantTypes") as grant_types_type,
        pg_typeof("redirectUris") as redirect_uris_type
      FROM oauth_clients
      ORDER BY "clientId"
    `);

    console.log('\n=== CURRENT DATA FORMAT ===');
    current.rows.forEach(row => {
      console.log(`\nClient: ${row.clientId}`);
      console.log(`grantTypes type: ${row.grant_types_type}`);
      console.log(`redirectUris type: ${row.redirect_uris_type}`);
      console.log(`grantTypes raw:`, row.grantTypes);
      console.log(`redirectUris raw:`, row.redirectUris);
      console.log(`allowedScopes raw:`, row.allowedScopes);
      console.log(`defaultScopes raw:`, row.defaultScopes);
    });

    // Function to convert PostgreSQL array format to comma-separated string
    function pgArrayToCommaSeparated(pgArray) {
      if (!pgArray) return '';

      // If it's already a string (comma-separated), return as is
      if (typeof pgArray === 'string' && !pgArray.startsWith('{')) {
        return pgArray;
      }

      // If it's a PostgreSQL array format like {"item1","item2","item3"}
      if (typeof pgArray === 'string' && pgArray.startsWith('{')) {
        // Remove curly braces and split by comma
        const items = pgArray
          .slice(1, -1) // Remove { and }
          .split(',')
          .map(item => item.replace(/"/g, '').trim()) // Remove quotes and trim
          .filter(item => item.length > 0); // Remove empty items

        return items.join(',');
      }

      // If it's already an array
      if (Array.isArray(pgArray)) {
        return pgArray.join(',');
      }

      return pgArray.toString();
    }

    console.log('\n=== CONVERTING DATA FORMAT ===');

    // Update each client's array fields
    for (const row of current.rows) {
      const convertedGrantTypes = pgArrayToCommaSeparated(row.grantTypes);
      const convertedRedirectUris = pgArrayToCommaSeparated(row.redirectUris);
      const convertedAllowedScopes = pgArrayToCommaSeparated(row.allowedScopes);
      const convertedDefaultScopes = pgArrayToCommaSeparated(row.defaultScopes);

      console.log(`\nConverting ${row.clientId}:`);
      console.log(`  grantTypes: ${row.grantTypes} → ${convertedGrantTypes}`);
      console.log(`  redirectUris: ${row.redirectUris} → ${convertedRedirectUris}`);
      console.log(`  allowedScopes: ${row.allowedScopes} → ${convertedAllowedScopes}`);
      console.log(`  defaultScopes: ${row.defaultScopes} → ${convertedDefaultScopes}`);

      // Update the database with converted values
      const updateResult = await client.query(`
        UPDATE oauth_clients
        SET
          "grantTypes" = $1,
          "redirectUris" = $2,
          "allowedScopes" = $3,
          "defaultScopes" = $4
        WHERE "clientId" = $5
        RETURNING "clientId", "grantTypes", "redirectUris", "allowedScopes", "defaultScopes"
      `, [
        convertedGrantTypes,
        convertedRedirectUris,
        convertedAllowedScopes,
        convertedDefaultScopes,
        row.clientId
      ]);

      console.log(`  ✅ Updated ${row.clientId}`);
    }

    // Verify the updates
    console.log('\n=== VERIFICATION ===');
    const verification = await client.query(`
      SELECT
        "clientId",
        "grantTypes",
        "redirectUris",
        "allowedScopes",
        "defaultScopes",
        pg_typeof("grantTypes") as grant_types_type,
        pg_typeof("redirectUris") as redirect_uris_type
      FROM oauth_clients
      ORDER BY "clientId"
    `);

    verification.rows.forEach(row => {
      console.log(`\nClient: ${row.clientId}`);
      console.log(`grantTypes: "${row.grantTypes}" (type: ${row.grant_types_type})`);
      console.log(`redirectUris: "${row.redirectUris}" (type: ${row.redirect_uris_type})`);
      console.log(`allowedScopes: "${row.allowedScopes}"`);
      console.log(`defaultScopes: "${row.defaultScopes}"`);

      // Test TypeORM simple-array parsing (split by comma)
      const grantTypesArray = row.grantTypes ? row.grantTypes.split(',').map(s => s.trim()) : [];
      const redirectUrisArray = row.redirectUris ? row.redirectUris.split(',').map(s => s.trim()) : [];

      console.log(`  → grantTypes as array:`, grantTypesArray);
      console.log(`  → redirectUris as array:`, redirectUrisArray);
      console.log(`  → includes 'http://localhost:4000/auth/callback':`, redirectUrisArray.includes('http://localhost:4000/auth/callback'));
    });

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

fixArrayFormat();
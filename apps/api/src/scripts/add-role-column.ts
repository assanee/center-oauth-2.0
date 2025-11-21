import { DataSource } from 'typeorm';
import { getDatabaseConfig } from '../config/database.config';
import { ConfigService } from '@nestjs/config';

async function addRoleColumn() {
  const configService = new ConfigService();
  const config = getDatabaseConfig(configService) as any;

  const dataSource = new DataSource({
    type: 'postgres',
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.database,
    synchronize: false,
    logging: true,
  });

  try {
    await dataSource.initialize();
    console.log('📦 Database connected');

    // Check if column exists
    const result = await dataSource.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name='users' AND column_name='role';
    `);

    if (result.length > 0) {
      console.log('✅ Column "role" already exists');
    } else {
      console.log('🔧 Adding "role" column to users table...');

      // Add role column
      await dataSource.query(`
        ALTER TABLE users
        ADD COLUMN role VARCHAR(20) DEFAULT 'user'
        CHECK (role IN ('user', 'admin', 'super_admin'));
      `);

      // Update existing admin user
      await dataSource.query(`
        UPDATE users
        SET role = 'super_admin'
        WHERE email = 'admin@center.com';
      `);

      console.log('✅ Column "role" added successfully');
      console.log('✅ Admin user updated to super_admin role');
    }

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await dataSource.destroy();
    console.log('📦 Database connection closed');
  }
}

addRoleColumn()
  .then(() => {
    console.log('✅ Migration completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  });
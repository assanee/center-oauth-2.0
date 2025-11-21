import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('oauth_device_codes')
export class OAuthDeviceCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  deviceCode: string;

  @Column({ unique: true })
  userCode: string;

  @Column()
  clientId: string;

  @Column({ nullable: true })
  userId?: string;

  @Column()
  verificationUri: string;

  @Column()
  verificationUriComplete: string;

  @Column('simple-array')
  scope: string[];

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ default: 5 })
  interval: number;

  @Column({ default: false })
  authorized: boolean;

  @Column({ default: false })
  used: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
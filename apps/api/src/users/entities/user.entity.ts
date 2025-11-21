import { Entity, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Exclude } from 'class-transformer';
import { Session } from '../../auth/entities/session.entity';
import { OAuthClient } from '../../oauth/entities/oauth-client.entity';
import { LinkedAccount } from '../../auth/entities/linked-account.entity';
import { SecurityEvent } from '../../auth/entities/security-event.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column({ default: false })
  emailVerified: boolean;

  @Column({ nullable: true })
  phone?: string;

  @Column({ default: false })
  phoneVerified: boolean;

  @Column({ nullable: true, select: false })
  @Exclude()
  password?: string;

  @Column()
  displayName: string;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ nullable: true })
  avatarUrl?: string;

  @Column({
    type: 'enum',
    enum: ['active', 'suspended', 'locked', 'deleted'],
    default: 'active'
  })
  status: 'active' | 'suspended' | 'locked' | 'deleted';

  @Column({
    type: 'enum',
    enum: ['user', 'admin', 'super_admin'],
    default: 'user'
  })
  role: 'user' | 'admin' | 'super_admin';

  @Column({ type: 'int', default: 0 })
  failedLoginAttempts: number;

  @Column({ type: 'timestamp', nullable: true })
  lockedUntil?: Date;

  @Column({ default: false })
  mfaEnabled: boolean;

  @Column({ nullable: true })
  googleId?: string;

  @Column({ nullable: true })
  facebookId?: string;

  @Column({ nullable: true })
  appleId?: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt?: Date;

  @OneToMany(() => Session, session => session.user)
  sessions: Session[];

  @OneToMany(() => OAuthClient, client => client.owner)
  oauthClients: OAuthClient[];

  @OneToMany(() => LinkedAccount, linkedAccount => linkedAccount.user, { cascade: true })
  linkedAccounts: LinkedAccount[];

  @OneToMany(() => SecurityEvent, securityEvent => securityEvent.user)
  securityEvents: SecurityEvent[];
}
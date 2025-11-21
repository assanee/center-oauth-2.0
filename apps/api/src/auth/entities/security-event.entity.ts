import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('security_events')
export class SecurityEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  type: string; // login_success, login_failed, mfa_enabled, mfa_disabled, password_changed, etc.

  @Column()
  description: string;

  @Column({ nullable: true })
  ipAddress?: string;

  @Column({ nullable: true })
  userAgent?: string;

  @Column({ nullable: true })
  location?: string;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, any>; // Additional event data

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => User, user => user.securityEvents)
  user: User;
}
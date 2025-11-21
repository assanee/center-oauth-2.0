import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('linked_accounts')
@Index(['userId', 'provider'], { unique: true })
@Index(['provider', 'providerId'], { unique: true })
export class LinkedAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column({
    type: 'enum',
    enum: ['google', 'facebook', 'apple', 'email'],
    default: 'email'
  })
  provider: 'google' | 'facebook' | 'apple' | 'email';

  @Column()
  providerId: string; // The ID from the provider (googleId, facebookId, appleId, or userId for email)

  @Column()
  email: string;

  @Column({ nullable: true })
  displayName?: string;

  @Column({ nullable: true })
  avatarUrl?: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isPrimary: boolean; // Mark one account as primary

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>; // Store additional provider data

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastUsedAt?: Date;

  @ManyToOne(() => User, user => user.linkedAccounts, { onDelete: 'CASCADE' })
  user: User;
}
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('revoked_tokens')
export class RevokedToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  tokenHash: string;

  @Column({
    type: 'enum',
    enum: ['access_token', 'refresh_token'],
  })
  tokenType: 'access_token' | 'refresh_token';

  @Column()
  clientId: string;

  @Column({ nullable: true })
  userId?: string;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @CreateDateColumn()
  revokedAt: Date;
}
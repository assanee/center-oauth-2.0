import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { OAuthCode } from './oauth-code.entity';

@Entity('oauth_clients')
export class OAuthClient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  clientId: string;

  @Column({ select: false, nullable: true })
  clientSecret?: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description?: string;

  @Column({ 
    type: 'enum', 
    enum: ['public', 'confidential'], 
    default: 'confidential' 
  })
  clientType: 'public' | 'confidential';

  @Column('text', { array: true })
  grantTypes: string[];

  @Column('text', { array: true })
  redirectUris: string[];

  @Column('text', { array: true })
  allowedScopes: string[];

  @Column('text', { array: true })
  defaultScopes: string[];

  @Column({ type: 'int', default: 3600 })
  accessTokenLifetime: number;

  @Column({ type: 'int', default: 2592000 })
  refreshTokenLifetime: number;

  @Column({ default: true })
  requirePkce: boolean;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isTrusted: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => User, user => user.oauthClients)
  owner: User;

}
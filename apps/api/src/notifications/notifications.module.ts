import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SendGridEmailService } from './sendgrid-email.service';

// Alias SendGridEmailService as EmailService for backward compatibility
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: 'EmailService',
      useClass: SendGridEmailService,
    },
    SendGridEmailService,
  ],
  exports: [SendGridEmailService, 'EmailService'],
})
export class NotificationsModule {}
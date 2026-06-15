import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { EmailModule } from 'src/email/email.module';
import { ParametersModule } from 'src/config/parameters/parameters.module';

@Module({
  controllers: [NotificationsController],
  imports: [PrismaModule, EmailModule, ParametersModule],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}

import { Module } from '@nestjs/common';
import { ParametersModule } from 'src/config/parameters/parameters.module';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { EmailTestController } from './email-test.controller';
import { EmailService } from './email.service';

@Module({
  imports: [ParametersModule, PrismaModule],
  controllers: [EmailTestController],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}

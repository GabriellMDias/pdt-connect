import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { PgModule } from 'src/db/pg/pg.module';
import { UsersModule } from 'src/config/users/users.module';
import { JwtStrategy } from './strategy/jwt.strategy';
import { IntegrationController } from './integrations/integration.controller';
import { IntegrationService } from './integrations/integration.service';
import { IntegrationClientService } from './integrations/integration-client.service';
import {
  IntegrationClientGuard,
  IntegrationUserGuard,
} from './integrations/integration.guard';

@Module({
  imports: [
    PrismaModule,
    PgModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '90 days' },
      }),
    }),
    UsersModule,
  ],
  controllers: [AuthController, IntegrationController],
  providers: [
    AuthService,
    JwtStrategy,
    IntegrationService,
    IntegrationClientService,
    IntegrationClientGuard,
    IntegrationUserGuard,
  ],
  exports: [IntegrationClientService],
})
export class AuthModule {}

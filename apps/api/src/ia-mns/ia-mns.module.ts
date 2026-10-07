import { Module } from "@nestjs/common";
import { AuthModule } from "src/auth/auth.module";
import { ParametersModule } from "src/config/parameters/parameters.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { IaMnsController } from "./ia-mns.controller";
import { IaMnsService } from "./ia-mns.service";

@Module({
  imports: [PrismaModule, AuthModule, ParametersModule],
  controllers: [IaMnsController],
  providers: [IaMnsService],
})
export class IaMnsModule {}

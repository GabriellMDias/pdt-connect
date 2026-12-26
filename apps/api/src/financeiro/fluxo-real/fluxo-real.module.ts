import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { FluxoRealController } from "./fluxo-real.controller";
import { FluxoRealService } from "./fluxo-real.service";

@Module({
  imports: [PgModule, PrismaModule],
  controllers: [FluxoRealController],
  providers: [FluxoRealService],
})
export class FluxoRealModule {}

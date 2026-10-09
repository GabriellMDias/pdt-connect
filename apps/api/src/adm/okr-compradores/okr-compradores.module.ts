import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { OkrCompradoresController } from "./okr-compradores.controller";
import { OkrCompradoresService } from "./okr-compradores.service";

@Module({ imports: [PgModule, PrismaModule], controllers: [OkrCompradoresController], providers: [OkrCompradoresService] })
export class OkrCompradoresModule {}

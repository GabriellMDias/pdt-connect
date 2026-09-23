import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { DatabaseConnectionsService } from "./database-connections.service";
import { CreateDatabaseConnectionDto } from "./dto/create-database-connection.dto";
import { UpdateDatabaseConnectionDto } from "./dto/update-database-connection.dto";

@Controller("database-connections")
export class DatabaseConnectionsController {
  constructor(private readonly databaseConnectionsService: DatabaseConnectionsService) {}

  @Get()
  findAll() {
    return this.databaseConnectionsService.findAll();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.databaseConnectionsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateDatabaseConnectionDto) {
    return this.databaseConnectionsService.create(dto);
  }

  @Post("test")
  test(@Body() dto: CreateDatabaseConnectionDto) {
    return this.databaseConnectionsService.test(dto);
  }

  @Post(":id/test")
  testById(@Param("id") id: string) {
    return this.databaseConnectionsService.testById(id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateDatabaseConnectionDto) {
    return this.databaseConnectionsService.update(id, dto);
  }

  @Put(":id")
  replace(@Param("id") id: string, @Body() dto: UpdateDatabaseConnectionDto) {
    return this.databaseConnectionsService.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.databaseConnectionsService.remove(id);
  }
}

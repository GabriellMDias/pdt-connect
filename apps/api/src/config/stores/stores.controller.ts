import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, NotFoundException, UseGuards, Query, Req } from '@nestjs/common';
import { StoresService } from './stores.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { StoreEntity } from './entities/store.entity';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { StoreVrEntity } from './entities/store-vr.entity';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { Permissions } from 'src/auth/decorators/permissions.decorator';

@Controller('stores')
@ApiTags('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:incluir')
  @ApiBearerAuth()
  @ApiCreatedResponse({type: StoreEntity})
  create(@Body() createStoreDto: CreateStoreDto) {
    return this.storesService.create(createStoreDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:consultar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity, isArray: true})
  findAll() {
    return this.storesService.findAll();
  }

  @Get('options')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiQuery({ name: 'permissionCode', required: false, type: String })
  @ApiOkResponse({type: StoreEntity, isArray: true})
  findOptions(@Req() req: any, @Query('permissionCode') permissionCode?: string) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.storesService.findOptions(userId, permissionCode);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:consultar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity})
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const store = await this.storesService.findOne(id);
    if(!store) {
      throw new NotFoundException(`Store with ${id} does not exist.`)
    }
    return store
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:editar')
  @ApiBearerAuth()
  @ApiCreatedResponse({type: StoreEntity})
  update(@Param('id', ParseIntPipe) id: number, 
         @Body() updateStoreDto: UpdateStoreDto) {
    return this.storesService.update(id, updateStoreDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:excluir')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreEntity})
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.storesService.remove(id);
  }

  @Post('get-stores-vr')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('stores:editar')
  @ApiBearerAuth()
  @ApiOkResponse({type: StoreVrEntity})
  getStoresFromVR() {
    return this.storesService.getStoresFromVR();
  }
}

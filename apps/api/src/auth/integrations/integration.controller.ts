import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
  ApiOkResponse,
} from "@nestjs/swagger";
import { IntegrationClientService } from "./integration-client.service";
import { IntegrationService } from "./integration.service";
import {
  IntegrationAuthorizationDto,
  IntegrationTokenDto,
} from "./integration.dto";
import {
  IntegrationClientGuard,
  IntegrationRequest,
  IntegrationUserGuard,
} from "./integration.guard";
import {
  IntegrationIdentityEntity,
  IntegrationTokenEntity,
  IntegrationRequestEntity,
  IntegrationCallbackEntity,
  IntegrationRevocationEntity,
} from "./integration.entity";

@Controller("auth/integrations")
@ApiTags("integration-identity")
export class IntegrationController {
  constructor(
    private readonly service: IntegrationService,
    private readonly clients: IntegrationClientService,
  ) {}

  @Get("request")
  @ApiOkResponse({ type: IntegrationRequestEntity })
  @Header("Cache-Control", "no-store")
  @ApiOperation({
    summary: "Valida o consumidor e o callback antes de exibir o login PDT",
  })
  request(@Query() dto: IntegrationAuthorizationDto) {
    return this.clients.authorizeRequest(dto);
  }

  @Post("authorize")
  @ApiOkResponse({ type: IntegrationCallbackEntity })
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(IntegrationUserGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Autoriza um código de uso único após login no PDT",
  })
  authorize(
    @Req() req: IntegrationRequest,
    @Body() dto: IntegrationAuthorizationDto,
  ) {
    return this.service.authorize(req.user.id, dto);
  }

  @Post("token")
  @ApiOkResponse({ type: IntegrationTokenEntity })
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(IntegrationClientGuard)
  @ApiHeader({ name: "X-PDT-Client-Id", required: true })
  @ApiHeader({ name: "X-PDT-Client-Secret", required: true })
  exchange(@Req() req: IntegrationRequest, @Body() dto: IntegrationTokenDto) {
    return this.service.exchange(req.integrationClientId, dto);
  }

  @Get("identity")
  @ApiOkResponse({ type: IntegrationIdentityEntity })
  @Header("Cache-Control", "no-store")
  @UseGuards(IntegrationClientGuard)
  @ApiHeader({ name: "X-PDT-Client-Id", required: true })
  @ApiHeader({ name: "X-PDT-Client-Secret", required: true })
  @ApiBearerAuth()
  identity(
    @Req() req: IntegrationRequest,
    @Headers("authorization") authorization?: string,
  ) {
    return this.service.identity(req.integrationClientId, authorization);
  }

  @Post("revoke")
  @ApiOkResponse({ type: IntegrationRevocationEntity })
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(IntegrationClientGuard)
  @ApiHeader({ name: "X-PDT-Client-Id", required: true })
  @ApiHeader({ name: "X-PDT-Client-Secret", required: true })
  @ApiBearerAuth()
  revoke(
    @Req() req: IntegrationRequest,
    @Headers("authorization") authorization?: string,
  ) {
    return this.service.revoke(req.integrationClientId, authorization);
  }
}

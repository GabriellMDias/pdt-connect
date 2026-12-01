import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DocumentBuilder } from "@nestjs/swagger";

export const API_PREFIX = "api";

/** Shared by the production bootstrap and isolated HTTP contract tests. */
export function configureHttp(app: INestApplication) {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
}

export function swaggerConfiguration() {
  return new DocumentBuilder()
    .setTitle("PdT")
    .setDescription("Pilar da Terra API")
    .setVersion("0.1")
    .addBearerAuth()
    .build();
}

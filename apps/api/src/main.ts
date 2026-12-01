import { HttpAdapterHost, NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { SwaggerModule } from "@nestjs/swagger";
import * as basicAuth from "express-basic-auth";
import { PrismaClientExceptionFilter } from "./db/prisma-client-exception/prisma-client-exception.filter";
import { configureHttp, swaggerConfiguration } from "./http/configure-http";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configureHttp(app);

  // Auth config for swagger
  app.use(
    ["/api-docs"],
    basicAuth({
      users: { [process.env.SWAGGER_USER]: process.env.SWAGGER_PASSWORD },
      challenge: true,
    }),
  );

  const config = swaggerConfiguration();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api-docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true, // ✅ mantém o token salvo no Swagger
    },
  });

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new PrismaClientExceptionFilter(httpAdapter));

  // Permite JSON.stringify em BigInt
  (BigInt.prototype as any).toJSON = function () {
    return this.toString();
  };

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();

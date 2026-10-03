import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import * as bcrypt from "bcrypt";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../../db/prisma/prisma.service";
import { PgService } from "../../db/pg/pg.service";
import { UsersService } from "../../config/users/users.service";
import { JwtStrategy } from "../strategy/jwt.strategy";
import { AuthService } from "../auth.service";
import { AuthController } from "../auth.controller";
import { IntegrationController } from "./integration.controller";
import { IntegrationService } from "./integration.service";
import {
  IntegrationClientService,
  hashCredential,
} from "./integration-client.service";
import {
  IntegrationClientGuard,
  IntegrationUserGuard,
} from "./integration.guard";

describe("Contrato de identidade de integração (HTTP)", () => {
  let app: INestApplication;
  let jwt: JwtService;
  let prisma: any;
  let user: any;
  let sessions: any[];
  const secret = randomBytes(32).toString("base64url");
  const issuer = "https://pdt.example.test";
  const callback = "https://ia.example.test/callback";
  const verifier = randomBytes(32).toString("base64url");
  const authorization = {
    client_id: "ia-mns",
    redirect_uri: callback,
    state: randomBytes(32).toString("base64url"),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  };
  const pg = { query: jest.fn() };

  beforeEach(async () => {
    sessions = [];
    user = {
      id: 7,
      identitySubject: "37c261ad-a457-49c5-b578-456a1cc127d3",
      name: "Pessoa",
      email: "pessoa@example.test",
      activeStatus: true,
      mobileEnabled: false,
      codigoUsuarioVrMaster: 44,
      credentialVersion: 2,
      password: bcrypt.hashSync("valid-password", 4),
      UserPermission: [
        {
          storeId: 3,
          permission: {
            code: "sales:read",
            active: true,
            useStorePermission: true,
          },
        },
        {
          storeId: 1,
          permission: {
            code: "sales:read",
            active: true,
            useStorePermission: true,
          },
        },
        {
          storeId: 3,
          permission: {
            code: "sales:read",
            active: true,
            useStorePermission: true,
          },
        },
        {
          storeId: null,
          permission: {
            code: "users:consultar",
            active: true,
            useStorePermission: false,
          },
        },
        {
          storeId: null,
          permission: {
            code: "disabled",
            active: false,
            useStorePermission: true,
          },
        },
      ],
    };
    prisma = {
      user: {
        findFirst: jest.fn(async ({ where }) => {
          if (where.email)
            return where.email.equals.toLowerCase() === user?.email
              ? user
              : null;
          return where.codigoUsuarioVrMaster === user?.codigoUsuarioVrMaster
            ? user
            : null;
        }),
        findUnique: jest.fn(async ({ where, select }) => {
          if (where.id !== user?.id) return null;
          const result = Object.fromEntries(
            Object.keys(select)
              .filter((key) => key !== "UserPermission")
              .map((key) => [key, user[key]]),
          );
          result.UserPermission = user.UserPermission.filter(
            (row) => row.permission.active,
          );
          return result;
        }),
      },
      integrationSession: {
        create: jest.fn(async ({ data }) => {
          const session = {
            id: randomBytes(16).toString("hex"),
            consumedAt: null,
            tokenExpiresAt: null,
            ...data,
          };
          sessions.push(session);
          return session;
        }),
        findUnique: jest.fn(async ({ where }) => {
          // Cópia, como uma leitura real: concorrentes não compartilham o objeto mutável.
          const session = sessions.find((row) =>
            Object.entries(where).every(([key, value]) => row[key] === value),
          );
          return session ? { ...session } : null;
        }),
        updateMany: jest.fn(async ({ where, data }) => {
          const session = sessions.find(
            (row) =>
              row.id === where.id &&
              row.consumedAt === null &&
              row.codeExpiresAt > where.codeExpiresAt.gt,
          );
          if (!session) return { count: 0 };
          Object.assign(session, data);
          return { count: 1 };
        }),
        deleteMany: jest.fn(async ({ where }) => {
          const before = sessions.length;
          sessions = sessions.filter((row) => row.id !== where.id);
          return { count: before - sessions.length };
        }),
      },
    };
    pg.query.mockResolvedValue({ rows: [{ id: 44 }] });
    const config = {
      get: (key: string) =>
        ({
          JWT_SECRET: "test-only-internal-jwt-signing-key",
          PDT_IDENTITY_ISSUER: issuer,
          PDT_IDENTITY_CLIENTS: JSON.stringify([
            {
              id: "ia-mns",
              name: "IA-MNS",
              secretSha256: hashCredential(secret),
              redirectUris: [callback],
            },
            {
              id: "other",
              name: "Outro",
              secretSha256: hashCredential(secret),
              redirectUris: [callback],
            },
          ]),
        })[key],
    };
    const module = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({
          secret: config.get("JWT_SECRET"),
          signOptions: { expiresIn: "90 days" },
        }),
      ],
      controllers: [AuthController, IntegrationController],
      providers: [
        AuthService,
        JwtStrategy,
        IntegrationService,
        IntegrationClientService,
        IntegrationClientGuard,
        IntegrationUserGuard,
        { provide: ConfigService, useValue: config },
        { provide: PrismaService, useValue: prisma },
        { provide: PgService, useValue: pg },
        {
          provide: UsersService,
          useValue: {
            findUserWithPermissions: jest.fn(async (id) =>
              user?.id === id ? user : null,
            ),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    jwt = module.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function client(req: request.Test, id = "ia-mns") {
    return req.set("X-PDT-Client-Id", id).set("X-PDT-Client-Secret", secret);
  }

  async function code() {
    const result = await request(app.getHttpServer())
      .post("/api/auth/integrations/authorize")
      .set("Authorization", `Bearer ${jwt.sign({ userId: user.id })}`)
      .send(authorization)
      .expect(200);
    const url = new URL(result.body.redirectUrl);
    expect(url.origin + url.pathname).toBe(callback);
    expect(url.searchParams.get("state")).toBe(authorization.state);
    expect(url.searchParams.get("iss")).toBe(issuer);
    return url.searchParams.get("code");
  }

  async function token() {
    const value = await code();
    const result = await client(
      request(app.getHttpServer()).post("/api/auth/integrations/token"),
    )
      .send({ code: value, redirect_uri: callback, code_verifier: verifier })
      .expect(200);
    expect(result.body).toEqual({ accessToken: expect.stringMatching(/^[a-zA-Z0-9_-]{43}$/), tokenType: 'Bearer', expiresIn: 300, scope: 'identity:read' });
    return result.body.accessToken;
  }

  const identity = (value: string, id = "ia-mns") =>
    client(
      request(app.getHttpServer()).get("/api/auth/integrations/identity"),
      id,
    ).set("Authorization", `Bearer ${value}`);

  it("preserva login por e-mail, JWT de 90 dias e /auth/validate vazio", async () => {
    const result = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email: user.email.toUpperCase(), password: "valid-password" })
      .expect(201);
    expect(Object.keys(result.body)).toEqual(["accessToken"]);
    const payload = jwt.verify(result.body.accessToken);
    expect(payload.userId).toBe(7);
    expect(payload.exp - payload.iat).toBe(90 * 24 * 3600);
    const validation = await request(app.getHttpServer())
      .get("/api/auth/validate")
      .set("Authorization", `Bearer ${result.body.accessToken}`)
      .expect(200);
    expect(validation.text).toBe("");
  });

  it("preserva login VRMaster e o JWT por query nos endpoints legados", async () => {
    const result = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ login: "pessoa.vr", password: "valid-password" })
      .expect(201);
    expect(pg.query).toHaveBeenCalledWith(
      expect.stringContaining("lower(login)"),
      ["pessoa.vr"],
    );
    await request(app.getHttpServer())
      .get("/api/auth/validate")
      .query({ token: result.body.accessToken })
      .expect(200);
  });

  it("valida o pedido público sem expor segredo ou redirecionar", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/auth/integrations/request")
      .query(authorization)
      .expect(200);
    expect(response.body).toEqual({
      clientId: "ia-mns",
      clientName: "IA-MNS",
      issuer,
    });
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it.each([
    { client_id: "unknown" },
    { redirect_uri: "https://attacker.test/callback" },
    { redirect_uri: `${callback}/suffix` },
    { redirect_uri: `${callback}?extra=1` },
    { code_challenge_method: "plain" },
    { code_challenge: "short" },
    { state: "short" },
  ])("nega solicitação inválida %j", async (changes) => {
    await request(app.getHttpServer())
      .get("/api/auth/integrations/request")
      .query({ ...authorization, ...changes })
      .expect(400);
    expect(sessions).toHaveLength(0);
  });

  it("exige JWT no header para emitir código", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/integrations/authorize")
      .query({ token: jwt.sign({ userId: 7 }) })
      .send(authorization)
      .expect(401);
    await request(app.getHttpServer())
      .post("/api/auth/integrations/authorize")
      .send(authorization)
      .expect(401);
  });

  it("retorna somente identidade selecionada e grants ativos, sem ampliar lojas", async () => {
    const value = await token();
    const result = await identity(value).expect(200);
    expect(result.body).toEqual({
      contractVersion: 1,
      issuer,
      subject: user.identitySubject,
      audience: "ia-mns",
      authenticated: true,
      evaluatedAt: expect.any(String),
      user: {
        id: 7,
        name: user.name,
        email: user.email,
        activeStatus: true,
        mobileEnabled: false,
        codigoUsuarioVrMaster: 44,
      },
      authorization: {
        superAdmin: false,
        permissions: [
          {
            code: "sales:read",
            global: false,
            stores: [1, 3],
            useStorePermission: true,
          },
          {
            code: "users:consultar",
            global: true,
            stores: [],
            useStorePermission: false,
          },
        ],
      },
    });
    expect(result.headers["cache-control"]).toBe("no-store");
    expect(prisma.user.findUnique).toHaveBeenLastCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          UserPermission: expect.objectContaining({
            where: { permission: { active: true } },
          }),
        }),
      }),
    );
    expect(
      prisma.user.findUnique.mock.calls.at(-1)[0].select.password,
    ).toBeUndefined();
    expect(JSON.stringify(sessions)).not.toContain(value);
    expect(JSON.stringify(result.body)).not.toMatch(
      /password|credentialVersion|secret|Hash/,
    );
  });

  it("mantém subject após alteração de nome/e-mail e reflete remoção de grants na próxima consulta", async () => {
    const value = await token();
    user.email = "changed@example.test";
    user.name = "Outro nome";
    user.UserPermission = [];
    const result = await identity(value).expect(200);
    expect(result.body.subject).toBe(user.identitySubject);
    expect(result.body.user.email).toBe(user.email);
    expect(result.body.authorization.permissions).toEqual([]);
  });

  it("representa admin id=0 com wildcard global mesmo sem grants", async () => {
    user.id = 0;
    user.UserPermission = [];
    const result = await identity(await token()).expect(200);
    expect(result.body.authorization).toEqual({
      superAdmin: true,
      permissions: [
        { code: "*", global: true, stores: [], useStorePermission: false },
      ],
    });
  });

  it("preserva grant global junto com lojas e a flag useStorePermission", async () => {
    user.UserPermission.push({
      storeId: null,
      permission: {
        code: "sales:read",
        active: true,
        useStorePermission: true,
      },
    });
    const result = await identity(await token()).expect(200);
    expect(result.body.authorization.permissions[0]).toEqual({
      code: "sales:read",
      global: true,
      stores: [1, 3],
      useStorePermission: true,
    });
  });

  it.each([
    "missing-client",
    "wrong-secret",
    "wrong-client",
    "wrong-verifier",
    "wrong-callback",
    "expired",
    "unknown-code",
  ])("nega troca inválida: %s", async (reason) => {
    const value = await code();
    if (reason === "expired") sessions[0].codeExpiresAt = new Date(0);
    let req = request(app.getHttpServer()).post("/api/auth/integrations/token");
    if (reason !== "missing-client")
      req = client(req, reason === "wrong-client" ? "other" : "ia-mns");
    if (reason === "wrong-secret")
      req = req.set("X-PDT-Client-Secret", "x".repeat(43));
    await req
      .send({
        code: reason === "unknown-code" ? "x".repeat(43) : value,
        redirect_uri:
          reason === "wrong-callback" ? "https://attacker.test" : callback,
        code_verifier: reason === "wrong-verifier" ? "x".repeat(43) : verifier,
      })
      .expect(401);
    expect(sessions[0].accessTokenHash).toBeUndefined();
  });

  it("consome código uma vez, inclusive em duas trocas concorrentes", async () => {
    const value = await code();
    expect(JSON.stringify(sessions)).not.toContain(value);
    const exchange = () =>
      client(
        request(app.getHttpServer()).post("/api/auth/integrations/token"),
      ).send({ code: value, redirect_uri: callback, code_verifier: verifier });
    const responses = await Promise.all([exchange(), exchange()]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 401,
    ]);
    await exchange().expect(401);
    expect(prisma.integrationSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: sessions[0].id,
          consumedAt: null,
          codeExpiresAt: { gt: expect.any(Date) },
        },
      }),
    );
  });

  it.each(["inactive", "unlinked", "password-changed", "deleted"])(
    "revalida usuário ao trocar código: %s",
    async (reason) => {
      const value = await code();
      if (reason === "inactive") user.activeStatus = false;
      if (reason === "unlinked") user.codigoUsuarioVrMaster = null;
      if (reason === "password-changed") user.credentialVersion++;
      if (reason === "deleted") user = null;
      await client(
        request(app.getHttpServer()).post("/api/auth/integrations/token"),
      )
        .send({ code: value, redirect_uri: callback, code_verifier: verifier })
        .expect(401);
    },
  );

  it.each(["inactive", "unlinked", "password-changed", "deleted", "expired"])(
    "revalida token e usuário em toda consulta: %s",
    async (reason) => {
      const value = await token();
      if (reason === "inactive") user.activeStatus = false;
      if (reason === "unlinked") user.codigoUsuarioVrMaster = null;
      if (reason === "password-changed") user.credentialVersion++;
      if (reason === "deleted") user = null;
      if (reason === "expired") sessions[0].tokenExpiresAt = new Date(0);
      await identity(value).expect(401);
    },
  );

  it("exige cliente e token corretos e não aceita credenciais legadas", async () => {
    const value = await token();
    await identity(value, "other").expect(401);
    await identity(jwt.sign({ userId: user.id })).expect(401);
    await client(
      request(app.getHttpServer()).get("/api/auth/integrations/identity"),
    )
      .query({ token: value })
      .expect(401);
    await request(app.getHttpServer())
      .get("/api/auth/integrations/identity")
      .set("Authorization", `Bearer ${value}`)
      .expect(401);
    await request(app.getHttpServer())
      .get("/api/auth/validate")
      .set("Authorization", `Bearer ${value}`)
      .expect(401);
  });

  it("revoga somente token do próprio consumidor", async () => {
    const value = await token();
    await client(
      request(app.getHttpServer()).post("/api/auth/integrations/revoke"),
      "other",
    )
      .set("Authorization", `Bearer ${value}`)
      .expect(401);
    await identity(value).expect(200);
    await client(
      request(app.getHttpServer()).post("/api/auth/integrations/revoke"),
    )
      .set("Authorization", `Bearer ${value}`)
      .expect(200);
    await identity(value).expect(401);
  });

  it("documenta respostas do contrato em OpenAPI", async () => {
    const { SwaggerModule, DocumentBuilder } = await import("@nestjs/swagger");
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );
    expect(
      document.paths["/api/auth/integrations/identity"].get.responses["200"],
    ).toMatchObject({
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/IntegrationIdentityEntity" },
        },
      },
    });
    expect(document.components.schemas.IntegrationIdentityEntity).toMatchObject(
      { properties: { subject: { format: "uuid" } } },
    );
  });
});

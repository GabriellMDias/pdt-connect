import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { ParametersService } from "src/config/parameters/parameters.service";

export type SendMailParams = {
  to?: string | string[];
  subject: string;
  messageId?: string;
  text?: string;
  html?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>;
};

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromEmail: string;
  fromName: string;
};

@Injectable()
export class EmailService {
  private static readonly PARAM_SMTP_HOST = "SMTP_HOST";
  private static readonly PARAM_SMTP_PORT = "SMTP_PORT";
  private static readonly PARAM_SMTP_SECURE = "SMTP_SECURE";
  private static readonly PARAM_SMTP_USER = "SMTP_USER";
  private static readonly PARAM_SMTP_PASSWORD = "SMTP_PASSWORD";
  private static readonly PARAM_SMTP_FROM_EMAIL = "SMTP_FROM_EMAIL";
  private static readonly PARAM_SMTP_FROM_NAME = "SMTP_FROM_NAME";
  private static readonly UNSET_MARKERS = new Set([
    "",
    "**preencher**",
    "**trocar**",
  ]);

  constructor(private readonly parameters: ParametersService) {}

  async sendMail(params: SendMailParams): Promise<void> {
    const config = await this.getSmtpConfig();
    const message = this.normalizeMessage(params);

    let transporter: Transporter | undefined;
    try {
      transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.password,
        },
      });

      await transporter.sendMail({
        from: this.formatFrom(config.fromEmail, config.fromName),
        to: message.to,
        cc: message.cc,
        bcc: message.bcc,
        subject: message.subject,
        messageId: message.messageId,
        text: params.text,
        html: params.html,
        attachments: params.attachments?.map((attachment) => ({
          filename: this.sanitizeAttachmentName(attachment.filename),
          content: attachment.content,
          contentType: attachment.contentType,
        })),
      });
    } catch {
      throw new BadRequestException(
        "Falha ao enviar e-mail via SMTP. Verifique host, porta, SSL/TLS, usuario, senha e remetente.",
      );
    } finally {
      transporter?.close();
    }
  }

  async sendTestMail(to: string): Promise<void> {
    await this.sendMail({
      to,
      subject: "Teste de envio - PDT Connect",
      text: "Este e-mail confirma que os parametros SMTP do PDT Connect estao funcionando.",
      html: "<p>Este e-mail confirma que os parametros SMTP do <strong>PDT Connect</strong> estao funcionando.</p>",
    });
  }

  private async getSmtpConfig(): Promise<SmtpConfig> {
    const [
      hostRaw,
      portRaw,
      secureRaw,
      userRaw,
      passwordRaw,
      fromEmailRaw,
      fromNameRaw,
    ] = await Promise.all([
      this.getParameterValue(EmailService.PARAM_SMTP_HOST),
      this.getParameterValue(EmailService.PARAM_SMTP_PORT),
      this.getParameterValue(EmailService.PARAM_SMTP_SECURE),
      this.getParameterValue(EmailService.PARAM_SMTP_USER),
      this.getParameterValue(EmailService.PARAM_SMTP_PASSWORD),
      this.getParameterValue(EmailService.PARAM_SMTP_FROM_EMAIL),
      this.getParameterValue(EmailService.PARAM_SMTP_FROM_NAME),
    ]);

    const host = String(hostRaw ?? "").trim();
    const port = Number(portRaw);
    const secure = this.toBoolean(secureRaw);
    const user = String(userRaw ?? "").trim();
    const password = String(passwordRaw ?? "");
    const fromEmail = String(fromEmailRaw ?? "").trim();
    const fromName = String(fromNameRaw ?? "").trim();

    const missing: string[] = [];
    if (!this.isConfiguredValue(host))
      missing.push(EmailService.PARAM_SMTP_HOST);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      missing.push(EmailService.PARAM_SMTP_PORT);
    }
    if (!this.isConfiguredValue(user))
      missing.push(EmailService.PARAM_SMTP_USER);
    if (!this.isConfiguredValue(password))
      missing.push(EmailService.PARAM_SMTP_PASSWORD);
    if (!this.isConfiguredValue(fromEmail))
      missing.push(EmailService.PARAM_SMTP_FROM_EMAIL);

    if (missing.length) {
      throw new BadRequestException(
        `Parametros SMTP incompletos: ${missing.join(", ")}.`,
      );
    }

    return {
      host,
      port,
      secure,
      user,
      password,
      fromEmail,
      fromName: this.isConfiguredValue(fromName) ? fromName : "",
    };
  }

  private async getParameterValue(code: string): Promise<unknown> {
    try {
      const param = await this.parameters.getRawEffectiveByCode(code);
      return param?.value;
    } catch (error) {
      if (error instanceof NotFoundException) {
        return undefined;
      }
      throw error;
    }
  }

  private normalizeMessage(params: SendMailParams) {
    const to = params.to ? this.normalizeRecipients(params.to) : undefined;
    const cc = params.cc ? this.normalizeRecipients(params.cc) : undefined;
    const bcc = params.bcc ? this.normalizeRecipients(params.bcc) : undefined;
    if (![to, cc, bcc].some(hasRecipients)) {
      throw new BadRequestException("Informe ao menos um destinatario.");
    }

    const subject = this.sanitizeHeaderValue(params.subject);
    if (!subject) {
      throw new BadRequestException("Informe o assunto do e-mail.");
    }

    return {
      to,
      cc,
      bcc,
      subject,
      messageId: params.messageId
        ? this.sanitizeHeaderValue(params.messageId)
        : undefined,
    };
  }

  private normalizeRecipients(value: string | string[]): string | string[] {
    if (Array.isArray(value)) {
      return value
        .map((item) => this.sanitizeHeaderValue(item))
        .filter(Boolean);
    }
    return this.sanitizeHeaderValue(value);
  }

  private formatFrom(email: string, name: string): string {
    const normalizedEmail = this.sanitizeHeaderValue(email);
    const normalizedName = this.sanitizeDisplayName(name);
    return normalizedName
      ? `${normalizedName} <${normalizedEmail}>`
      : normalizedEmail;
  }

  private sanitizeHeaderValue(value: unknown): string {
    return String(value ?? "")
      .replace(/[\r\n]+/g, " ")
      .trim();
  }

  private sanitizeDisplayName(value: unknown): string {
    return this.sanitizeHeaderValue(value).replace(/[<>]/g, "").trim();
  }

  private sanitizeAttachmentName(value: unknown): string {
    const normalized = this.sanitizeHeaderValue(value)
      .replace(/[\\/:*?"<>|]/g, "-")
      .slice(0, 180);
    return normalized || "anexo";
  }

  private toBoolean(value: unknown): boolean {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const normalized = String(value ?? "")
      .trim()
      .toLowerCase();
    return normalized === "true" || normalized === "1";
  }

  private isConfiguredValue(value: string): boolean {
    return !EmailService.UNSET_MARKERS.has(String(value ?? "").trim());
  }
}

function hasRecipients(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
}

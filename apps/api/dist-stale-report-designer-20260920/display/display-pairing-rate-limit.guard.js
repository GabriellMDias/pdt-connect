"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayPairingRateLimitGuard = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let DisplayPairingRateLimitGuard = class DisplayPairingRateLimitGuard {
    constructor(config) {
        this.buckets = new Map();
        this.limit = this.readPositiveInt(config.get("DISPLAY_PAIRING_RATE_LIMIT"), 10);
        this.windowMs =
            this.readPositiveInt(config.get("DISPLAY_PAIRING_RATE_WINDOW_SECONDS"), 900) * 1000;
    }
    canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const ip = request.ip ?? request.socket?.remoteAddress ?? "unknown";
        const deviceIdentifier = request.body?.deviceIdentifier ?? "invalid";
        const now = Date.now();
        const keys = [`ip:${ip}`, `display:${deviceIdentifier}`];
        for (const key of keys) {
            const current = this.buckets.get(key);
            if (current && current.resetAt > now && current.count >= this.limit) {
                throw new common_1.HttpException({
                    code: "display_pairing_rate_limited",
                    message: "Muitas solicitacoes de vinculacao. Tente novamente mais tarde.",
                }, common_1.HttpStatus.TOO_MANY_REQUESTS);
            }
        }
        for (const key of keys) {
            const current = this.buckets.get(key);
            if (!current || current.resetAt <= now) {
                this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
            }
            else {
                current.count += 1;
            }
        }
        this.prune(now);
        return true;
    }
    readPositiveInt(raw, fallback) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
    }
    prune(now) {
        if (this.buckets.size < 1000)
            return;
        for (const [key, bucket] of this.buckets) {
            if (bucket.resetAt <= now)
                this.buckets.delete(key);
        }
    }
};
exports.DisplayPairingRateLimitGuard = DisplayPairingRateLimitGuard;
exports.DisplayPairingRateLimitGuard = DisplayPairingRateLimitGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], DisplayPairingRateLimitGuard);
//# sourceMappingURL=display-pairing-rate-limit.guard.js.map
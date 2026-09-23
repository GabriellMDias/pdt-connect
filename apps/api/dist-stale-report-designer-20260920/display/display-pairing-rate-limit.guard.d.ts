import { CanActivate, ExecutionContext } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
export declare class DisplayPairingRateLimitGuard implements CanActivate {
    private readonly buckets;
    private readonly limit;
    private readonly windowMs;
    constructor(config: ConfigService);
    canActivate(context: ExecutionContext): boolean;
    private readPositiveInt;
    private prune;
}

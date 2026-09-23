import { CanActivate, ExecutionContext } from "@nestjs/common";
import { DisplayService } from "./display.service";
export declare class DisplayAuthGuard implements CanActivate {
    private readonly displayService;
    constructor(displayService: DisplayService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}

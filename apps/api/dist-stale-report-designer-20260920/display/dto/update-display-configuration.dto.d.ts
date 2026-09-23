import { DisplayTheme } from "@prisma/client";
export declare class UpdateDisplayConfigurationDto {
    name: string;
    storeId?: number | null;
    locationState?: string | null;
    locationCityCode?: number | null;
    locationCityName?: string | null;
    listTransitionSeconds: number;
    promoTransitionSeconds: number;
    theme: DisplayTheme;
    footerText?: string | null;
    verticalLayout: boolean;
    showLogo: boolean;
    promotionalOnly: boolean;
    showNews: boolean;
    expectedConfigurationRevision: number;
}

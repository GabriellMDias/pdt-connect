export declare const BaseICMSC100xC190: {
    code: string;
    description: string;
    groupName: string;
    fields: {
        name: string;
        description: string;
        order: number;
        dataType: string;
    }[];
    execute(notas: Map<string, {
        c100: import("../../parsers/types").RegistroC100;
        itens: import("../../parsers/types").RegistroC170[];
        resumosC190: import("../../parsers/types").RegistroC190[];
    }>): any[];
};

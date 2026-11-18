import { ApiProperty } from "@nestjs/swagger";

export class UserPermissionGrantEntity {
    @ApiProperty()
    code: string;

    @ApiProperty()
    global: boolean;

    @ApiProperty({ type: 'array', items: { type: 'integer' } })
    stores: number[];

    @ApiProperty()
    useStorePermission: boolean;

    @ApiProperty()
    groupPath: string;
}

export class UserPermissionEntity {
    @ApiProperty({ type: 'integer' })
    userId: number;

    @ApiProperty({ type: [UserPermissionGrantEntity] })
    permissions: UserPermissionGrantEntity[];
}

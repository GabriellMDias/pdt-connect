import { ApiProperty } from '@nestjs/swagger';
import { notificationDataSchema } from '../notification-data.schema';

export class NotificationRecipientEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  notificationId: number;

  @ApiProperty()
  userId: number;

  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  readAt?: Date | null;
}

export class NotificationContentEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  type: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  message: string;

  @ApiProperty(notificationDataSchema)
  data: unknown;

  @ApiProperty()
  createdAt: Date;
}

export class NotificationEntity extends NotificationContentEntity {
  @ApiProperty({ type: [NotificationRecipientEntity] })
  recipients: NotificationRecipientEntity[];
}

export class NotificationInboxItemEntity extends NotificationRecipientEntity {
  @ApiProperty({ type: NotificationContentEntity })
  notification: NotificationContentEntity;
}

export class NotificationsPageEntity {
  @ApiProperty({ type: [NotificationInboxItemEntity] })
  items: NotificationInboxItemEntity[];

  @ApiProperty({ type: 'integer' })
  page: number;

  @ApiProperty({ type: 'integer' })
  pageSize: number;

  @ApiProperty({ type: 'integer' })
  total: number;

  @ApiProperty({ type: 'integer' })
  totalPages: number;

  @ApiProperty({ type: 'integer' })
  unreadCount: number;
}

export class NotificationCountEntity {
  @ApiProperty({ type: 'integer' })
  count: number;
}

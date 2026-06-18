import { BadRequestException } from '@nestjs/common';

export class SpedValidationException extends BadRequestException {
  constructor(message: string) {
    super(message);
  }
}

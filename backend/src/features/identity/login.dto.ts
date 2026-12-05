import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'jan.kowalski@example.com' })
  @IsString()
  email!: string;

  @ApiProperty({ example: 'StrongPass1!' })
  @IsString()
  password!: string;
}

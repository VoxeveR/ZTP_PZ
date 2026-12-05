import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'jan.kowalski@example.com', description: 'Unique e-mail address (case-insensitive).' })
  @IsString()
  email!: string;

  @ApiProperty({
    example: 'StrongPass1!',
    description: 'At least 8 characters, one uppercase letter, one digit and one special character.',
  })
  @IsString()
  password!: string;

  @ApiProperty({ example: 'StrongPass1!', description: 'Must be identical to password.' })
  @IsString()
  confirmPassword!: string;

  @ApiProperty({ example: 'Jan', description: '2-50 letters.' })
  @IsString()
  firstName!: string;

  @ApiProperty({ example: 'Kowalski', description: '2-50 letters.' })
  @IsString()
  lastName!: string;
}

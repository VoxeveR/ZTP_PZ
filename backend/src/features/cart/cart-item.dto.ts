import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class CartItemCreateDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  productId!: number;

  @ApiProperty({
    example: 2,
    description:
      'Whole number of pieces, at least 1. Added to what is already in the cart; the sum may not exceed stock.',
  })
  @IsInt()
  quantity!: number;
}

export class CartItemUpdateDto {
  @ApiProperty({ example: 3, description: 'New whole number of pieces, at least 1 and at most the stock.' })
  @IsInt()
  quantity!: number;
}

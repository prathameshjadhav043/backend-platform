import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString, ArrayNotEmpty } from 'class-validator';

export class AssignRoleDto {
  @ApiProperty({
    type: [String],
    example: ['ADMIN', 'MODERATOR'],
    description: 'Role names to assign (replaces existing roles)',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  roles!: string[];
}

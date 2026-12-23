import { IsBoolean, IsInt, IsString, Matches, Max, Min } from 'class-validator';
import { UserQuery } from '../puzzles/dto';

export class MistakeAttemptDto extends UserQuery {
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,64}$/)
  gameId: string;

  @IsInt()
  @Min(1)
  @Max(2000)
  ply: number;

  @IsBoolean()
  win: boolean;
}

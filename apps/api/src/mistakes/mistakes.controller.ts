import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { UserQuery } from '../puzzles/dto';
import { MistakeAttemptDto } from './dto';
import { MistakesService } from './mistakes.service';

/** Sem @Public(): só com a chave de acesso (AccessKeyGuard). */
@Controller('mistakes')
export class MistakesController {
  constructor(private readonly mistakes: MistakesService) {}

  @Get('next')
  next(@Query() q: UserQuery) {
    return this.mistakes.next(q.userId);
  }

  @Post('attempt')
  @HttpCode(200)
  attempt(@Body() dto: MistakeAttemptDto) {
    return this.mistakes.attempt(dto.userId, dto.gameId, dto.ply, dto.win);
  }
}

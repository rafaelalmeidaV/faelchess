import { Module } from '@nestjs/common';
import { DailyService } from './daily.service';
import { PuzzlesController } from './puzzles.controller';
import { PuzzlesService } from './puzzles.service';

@Module({
  controllers: [PuzzlesController],
  providers: [PuzzlesService, DailyService],
})
export class PuzzlesModule {}

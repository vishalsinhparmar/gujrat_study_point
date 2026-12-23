import {APP_GUARD} from '@nestjs/core';
import {Controller, Get, Header, Module, ServiceUnavailableException} from '@nestjs/common';
import {SkipThrottle, ThrottlerGuard, ThrottlerModule} from '@nestjs/throttler';
import {ApiTags} from '@nestjs/swagger';
import {ContentModule} from './content/content.module';
import {DatabaseModule, DatabaseService} from './database.module';
import {QuizController} from './quiz/quiz.controller';

@ApiTags('Health')
@Controller({path: 'health', version: '1'})
class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @SkipThrottle()
  @Header('Cache-Control', 'no-store')
  live() {
    return {status: 'ok'};
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    try {
      const db = this.database.client;
      await Promise.all([
        db.contentTranslation.findFirst({select: {contentId: true}}),
        db.homepageFeature.findUniqueOrThrow({where: {id: 1}, select: {id: true}})
      ]);
      return {status: 'ok'};
    } catch {
      throw new ServiceUnavailableException('Content database is not ready.');
    }
  }
}

@Module({
  imports: [DatabaseModule, ContentModule, ThrottlerModule.forRoot([{ttl: 60_000, limit: 120}])],
  providers: [{provide: APP_GUARD, useClass: ThrottlerGuard}],
  controllers: [HealthController, QuizController]
})
export class AppModule {}

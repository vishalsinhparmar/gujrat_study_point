import {Controller, Get, Module, Param, Query} from '@nestjs/common';
import {ApiBadRequestResponse, ApiNotFoundResponse, ApiTags} from '@nestjs/swagger';
import {DatabaseModule} from '../database.module';
import {DetailParams, ListQuery, LocaleParams} from './content.dto';
import {ContentRepository} from './content.repository';
import {ContentService} from './content.service';

@ApiTags('Public content')
@ApiBadRequestResponse({description: 'Invalid route or query parameters.'})
@Controller({path: 'content', version: '1'})
class ContentController {
  constructor(private readonly service: ContentService) {}

  @Get(':locale')
  list(@Param() params: LocaleParams, @Query() query: ListQuery) {
    return this.service.list(params.locale, query);
  }

  @Get(':locale/homepage')
  homepage(@Param() params: LocaleParams) {
    return this.service.homepage(params.locale);
  }

  @Get(':locale/sitemap')
  sitemap(@Param() params: LocaleParams) {
    return this.service.sitemap(params.locale);
  }

  @Get(':locale/:kind/:slug')
  @ApiNotFoundResponse({description: 'No published translation matches the requested URL.'})
  detail(@Param() params: DetailParams) {
    return this.service.get(params);
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [ContentController],
  providers: [ContentRepository, ContentService]
})
export class ContentModule {}

import {readMedia} from '@gsp/database';
import {BadRequestException, Controller, Get, Header, Module, NotFoundException, Param, ParseUUIDPipe, Query, Res} from '@nestjs/common';
import {ApiBadRequestResponse, ApiNotFoundResponse, ApiTags} from '@nestjs/swagger';
import {DatabaseModule} from '../database.module';
import {DetailParams, ListQuery, LocaleParams} from './content.dto';
import {ContentRepository} from './content.repository';
import {ContentService} from './content.service';
import {coverVariant, coverWidths} from './image-variants';
import {ArticleInteractions} from './article-interactions';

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

  @Get(':locale/:kind/:slug/navigation')
  navigation(@Param() params: DetailParams) {
    return this.service.navigation(params);
  }
}

@Controller({path: 'media', version: '1'})
class MediaController {
  constructor(private readonly repository: ContentRepository) {}

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async attachment(@Param('id', ParseUUIDPipe) id: string, @Query('w') width: string | undefined, @Res() response: MediaResponse) {
    if (width !== undefined && !coverWidths.has(width)) throw new BadRequestException('Unsupported image width.');
    const media = await this.repository.attachment(id);
    if (!media) throw new NotFoundException();
    if (width !== undefined && media.mimeType.startsWith('image/')) {
      const variant = await coverVariant(media.storageKey, media.mimeType, width);
      if (variant) {
        response.setHeader('Content-Type', 'image/webp');
        return response.send(variant);
      }
    }
    const file = await readMedia(media.storageKey, media.mimeType).catch(() => null);
    if (!file) throw new NotFoundException();
    if (file.location) return response.redirect(302, file.location);
    response.setHeader('Content-Type', media.mimeType);
    if (media.mimeType === 'application/pdf') response.setHeader('Content-Disposition', 'attachment; filename="document.pdf"');
    response.send(file.bytes!);
  }
}

type MediaResponse = {
  redirect(status: number, location: string): void;
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
};

@Module({
  imports: [DatabaseModule],
  controllers: [ContentController, MediaController, ArticleInteractions],
  providers: [ContentRepository, ContentService]
})
export class ContentModule {}

import {ArticleMetric, findPdfPublication, publicationPdfRevision, publicContent, readMedia} from '@gsp/database';
import {Controller, Get, Header, Headers, NotFoundException, Param, Post, Res} from '@nestjs/common';
import {Throttle} from '@nestjs/throttler';
import {IsIn} from 'class-validator';
import type {ServerResponse} from 'node:http';
import {DatabaseService} from '../database.module';
import {requireVisitor, verifyVisitor} from '../visitor';
import {DetailParams} from './content.dto';

class EngagementParams extends DetailParams {
  @IsIn(['view', 'like', 'unlike'])
  action!: 'view' | 'like' | 'unlike';
}

@Controller({path: 'article/:locale/:kind/:slug', version: '1'})
export class ArticleInteractions {
  constructor(private readonly database: DatabaseService) {}

  @Get('pdf-info')
  @Header('Cache-Control', 'private, no-store')
  async pdfInfo(@Param() params: DetailParams) {
    const now = new Date();
    const item = await findPdfPublication(this.database.client, params.locale, {kind: params.kind, slug: params.slug}, now);
    if (!item) throw new NotFoundException();
    const revision = publicationPdfRevision(item, now);
    return {revision, current: process.env.GSP_PDF_DOWNLOADS_ENABLED === 'true' && item.articlePdf?.revision === revision};
  }

  @Get('pdf')
  async pdf(@Param() params: DetailParams, @Res() response: ServerResponse) {
    await this.deliver(params, response);
  }

  @Post('pdf')
  async countedPdf(@Param() params: DetailParams, @Headers('x-gsp-key') key: string | undefined,
    @Headers('x-gsp-visitor') visitor: string | undefined, @Res() response: ServerResponse) {
    await this.deliver(params, response, requireVisitor(key, visitor));
  }

  private async deliver(params: DetailParams, response: ServerResponse, visitor?: string) {
    if (process.env.GSP_PDF_DOWNLOADS_ENABLED !== 'true') throw new NotFoundException();
    const now = new Date();
    const db = this.database.client;
    const article = await findPdfPublication(db, params.locale, {kind: params.kind, slug: params.slug}, now);
    const pdf = article?.articlePdf;
    if (!article || !pdf || pdf.revision !== publicationPdfRevision(article, now) || pdf.media.mimeType !== 'application/pdf') {
      throw new NotFoundException();
    }
    const result = await readMedia(pdf.media.storageKey, pdf.media.mimeType).catch(() => null);
    if (!result) throw new NotFoundException();
    if (visitor) await this.claim(article.contentId, 'PDF', visitor, now).catch(() => undefined);
    response.setHeader('Cache-Control', 'private, no-store');
    if (result.location) {
      response.statusCode = 302;
      response.setHeader('Location', result.location);
      return response.end();
    }
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', 'attachment; filename="article.pdf"');
    return response.end(result.bytes);
  }

  @Get('engagement')
  @Header('Cache-Control', 'private, no-store')
  async counts(@Param() params: DetailParams, @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') visitor?: string) {
    verifyVisitor(key, visitor);
    const contentId = await this.articleId(params);
    const db = this.database.client;
    const [counts, likes, liked] = await Promise.all([
      db.articleMetricDay.groupBy({by: ['metric'], where: {contentId}, _sum: {count: true}}),
      db.articleLike.count({where: {contentId}}),
      visitor ? db.articleLike.findUnique({where: {contentId_visitor: {contentId, visitor}}}) : null
    ]);
    return {views: counts.find(entry => entry.metric === 'VIEW')?._sum.count ?? 0,
      downloads: counts.find(entry => entry.metric === 'PDF')?._sum.count ?? 0, likes, liked: Boolean(liked)};
  }

  @Post('engagement/:action')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({default: {limit: 60, ttl: 60_000}})
  async engage(@Param() params: EngagementParams,
    @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') token?: string) {
    const visitor = requireVisitor(key, token);
    const contentId = await this.articleId(params);
    const db = this.database.client;
    if (params.action === 'view') await this.claim(contentId, 'VIEW', visitor, new Date());
    else if (params.action === 'like') await db.articleLike.createMany({data: [{contentId, visitor}], skipDuplicates: true});
    else await db.articleLike.deleteMany({where: {contentId, visitor}});
    return this.counts(params, key, visitor);
  }

  private async articleId({locale, kind, slug}: DetailParams) {
    const row = await this.database.client.contentTranslation.findFirst({
      where: {locale, kind, slug, content: {...publicContent(new Date()), experienceVersion: 2}}, select: {contentId: true}
    });
    if (!row) throw new NotFoundException();
    return row.contentId;
  }

  private async claim(contentId: string, metric: ArticleMetric, visitor: string, now: Date) {
    const day = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
    await this.database.client.$transaction(async tx => {
      const claim = await tx.articleMetricClaim.createMany({data: [{contentId, metric, day, visitor}], skipDuplicates: true});
      if (claim.count) await tx.articleMetricDay.upsert({
        where: {contentId_day_metric: {contentId, day, metric}},
        create: {contentId, day, metric, count: 1}, update: {count: {increment: 1}}
      });
    });
  }
}

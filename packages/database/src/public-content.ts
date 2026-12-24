import {ContentKind, ContentStatus, type Prisma} from './generated/client';

export const educationalExperienceKinds: readonly ContentKind[] = [
  ContentKind.ARTICLE, ContentKind.EXAM
];

export const sourcedKinds: readonly ContentKind[] = [
  ContentKind.JOB, ContentKind.EXAM, ContentKind.RESULT, ContentKind.SCHEME
];

export function publicContent(now: Date): Prisma.ContentWhereInput {
  return {
    status: ContentStatus.PUBLISHED,
    publishedAt: {lte: now},
    OR: [
      {kind: {notIn: [...sourcedKinds]}},
      {sources: {some: {verifiedAt: {lte: now}, url: {startsWith: 'https://'}}}}
    ]
  };
}

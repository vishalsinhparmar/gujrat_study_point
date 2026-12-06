import {Injectable, Module, OnModuleDestroy} from '@nestjs/common';
import {createDatabase} from '@gsp/database';
import {readConfig} from './config';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly client = createDatabase(readConfig().databaseUrl);

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}

@Module({providers: [DatabaseService], exports: [DatabaseService]})
export class DatabaseModule {}

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ActivitiesRepository } from './activities.repository.js';
import { Activity, ActivitySchema } from './schemas/activity.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Activity.name, schema: ActivitySchema },
    ]),
  ],
  providers: [ActivitiesRepository],
})
export class ActivitiesModule {}

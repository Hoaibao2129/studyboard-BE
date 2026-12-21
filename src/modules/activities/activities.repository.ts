import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { BaseRepository } from '../../common/database/base.repository.js';
import { Activity } from './schemas/activity.schema.js';

@Injectable()
export class ActivitiesRepository extends BaseRepository<Activity> {
  constructor(@InjectModel(Activity.name) activityModel: Model<Activity>) {
    super(activityModel);
  }
}

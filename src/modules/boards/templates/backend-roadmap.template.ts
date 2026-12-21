import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  parseRoadmapTemplate,
  type RoadmapTemplate,
} from './roadmap-template.schema.js';

/** File JSON nằm cạnh file này (nest-cli copy sang dist qua `assets`). */
export const BACKEND_ROADMAP_FILE = join(
  import.meta.dirname,
  'backend-roadmap.json',
);

let cached: Promise<RoadmapTemplate> | undefined;

/** Đọc + validate lộ trình Backend một lần, các lần sau dùng cache. */
export function loadBackendRoadmap(): Promise<RoadmapTemplate> {
  cached ??= readFile(BACKEND_ROADMAP_FILE, 'utf8')
    .then((text) =>
      parseRoadmapTemplate(JSON.parse(text), BACKEND_ROADMAP_FILE),
    )
    .catch((error: unknown) => {
      cached = undefined; // lỗi đọc file không bị cache vĩnh viễn
      throw error;
    });
  return cached;
}

import { InjectionToken } from '@angular/core';
import { AwardsArchive, LoreCast, LoreWorld, SiteConfig } from '../core/backend/models';

export interface SitePort {
  getSiteConfig(): Promise<SiteConfig>;
  saveSiteConfig(config: SiteConfig): Promise<void>;
  getLoreWorld(): Promise<LoreWorld>;
  saveLoreWorld(world: LoreWorld): Promise<void>;
  getLoreCast(): Promise<LoreCast>;
  saveLoreCast(cast: LoreCast): Promise<void>;
  getAwardsArchive(year: number): Promise<AwardsArchive | null>;
  saveAwardsArchive(archive: AwardsArchive): Promise<void>;
}

export const SITE = new InjectionToken<SitePort>('SITE');

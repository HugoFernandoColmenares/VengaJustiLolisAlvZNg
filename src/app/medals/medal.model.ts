import { UserRole } from '../core/backend/models';

export type MedalKind = 'rank' | 'group' | (string & {});

export interface Medal {
  id: string;
  kind: MedalKind;
  label: string;
  detail: string;
  tone: 'yellow' | 'pink' | 'blue' | 'green' | 'purple' | 'orange';
}

export interface MedalSubject {
  role: UserRole;
  groupId?: string | null;
  groupName?: string | null;
}

export interface MedalSource {
  kind: MedalKind;
  collect(subject: MedalSubject): Medal[];
}

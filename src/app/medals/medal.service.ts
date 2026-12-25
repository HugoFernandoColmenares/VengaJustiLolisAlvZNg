import { Injectable } from '@angular/core';
import { UserRole } from '../core/backend/models';
import { Medal, MedalSource, MedalSubject } from './medal.model';

const RANK: Record<UserRole, Medal> = {
  admin: { id: 'rank-admin', kind: 'rank', label: 'Admin', detail: 'Administra el sitio y las cuentas.', tone: 'pink' },
  editor: { id: 'rank-editor', kind: 'rank', label: 'Editor', detail: 'Publica posts y cuida el lore.', tone: 'blue' },
  user: { id: 'rank-user', kind: 'rank', label: 'Usuario', detail: 'Miembro del grupo.', tone: 'yellow' },
};

const rankSource: MedalSource = {
  kind: 'rank',
  collect: subject => [RANK[subject.role] ?? RANK.user],
};

const groupSource: MedalSource = {
  kind: 'group',
  collect: subject => subject.groupId
    ? [{
        id: `group-${subject.groupId}`,
        kind: 'group',
        label: subject.groupName || subject.groupId,
        detail: 'Grupo organizado elegido en el perfil.',
        tone: 'green',
      }]
    : [],
};

@Injectable({ providedIn: 'root' })
export class MedalService {
  private readonly sources: MedalSource[] = [rankSource, groupSource];

  register(source: MedalSource) {
    if (!this.sources.some(item => item.kind === source.kind)) this.sources.push(source);
  }

  medalsFor(subject: MedalSubject): Medal[] {
    return this.sources.flatMap(source => source.collect(subject));
  }
}

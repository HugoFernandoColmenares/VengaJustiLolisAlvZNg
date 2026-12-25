import { AwardsPort } from '../../awards/awards.port';
import { EditorialPort } from '../../editorial/editorial.port';
import { ForumPort } from '../../forum/forum.port';
import { IdentityPort } from '../../identity/identity.port';
import { SitePort } from '../../site/site.port';

/**
 * Una sola implementación (Firebase o demo) detrás de los puertos.
 * La UI no inyecta este tipo: pide el puerto que usa.
 */
export interface Backend extends IdentityPort, AwardsPort, EditorialPort, SitePort, ForumPort {}

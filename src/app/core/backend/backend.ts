import { AwardsPort } from '../../awards/awards.port';
import { EditorialPort } from '../../editorial/editorial.port';
import { IdentityPort } from '../../identity/identity.port';

/**
 * Una sola implementación (Firebase o demo) detrás de los tres puertos.
 * La UI no inyecta este tipo: pide el puerto que usa.
 */
export interface Backend extends IdentityPort, AwardsPort, EditorialPort {}

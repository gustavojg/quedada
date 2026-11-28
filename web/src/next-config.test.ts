import { describe, expect, it } from 'vitest';
import config from '../next.config';

/**
 * `experimental.agentUpgrade: false`: Next 16.4.4 trae la política 'security' por defecto y, si detecta un agente
 * (CLAUDECODE, AI_AGENT...) y npm publica un aviso para la versión, aborta `next build` con SecurityFatalError.
 * Fijarlo en la config hace que el build no dependa de qué variables de agente haya en el entorno.
 */
describe('next.config.ts: aviso de actualización para agentes desactivado', () => {
  it('producción (next build) fija experimental.agentUpgrade = false', () => {
    expect(config('phase-production-build').experimental?.agentUpgrade).toBe(false);
  });

  it('desarrollo (next dev) también, porque next dev muestra el mismo aviso', () => {
    expect(config('phase-development-server').experimental?.agentUpgrade).toBe(false);
  });
});

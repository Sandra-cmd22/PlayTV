/** Política de hwdec — sem desligar HW globalmente sem evidência. */

export type MpvHwdecPolicy = 'auto' | 'no' | 'auto-fallback';

export function resolveMpvHwdecPolicy(): MpvHwdecPolicy {
  const raw = process.env.PLAYTV_MPV_HWDEC?.trim().toLowerCase();
  if (!raw) return 'auto-fallback';
  if (raw === 'no' || raw === 'off' || raw === 'false' || raw === '0') return 'no';
  if (raw === 'auto') return 'auto';
  if (raw === 'auto-fallback' || raw === 'fallback' || raw === 'safe') return 'auto-fallback';
  return 'auto-fallback';
}

export function mpvSpawnHwdecArg(policy: MpvHwdecPolicy): string {
  return policy === 'no' ? '--hwdec=no' : '--hwdec=auto';
}
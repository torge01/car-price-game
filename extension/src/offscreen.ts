// Runs the long network orchestration. An MV3 service worker is killed when a single
// fetch response takes >30 s (the draft create can take ~60 s); an offscreen document is not.
import { runIntake, IntakeError, type IntakeConfig, type IntakeInput } from './intake';

type Run = { target: 'offscreen'; type: 'run'; input: IntakeInput; cfg: IntakeConfig };

chrome.runtime.onMessage.addListener((m: Run) => {
  if (m?.target !== 'offscreen' || m.type !== 'run') return;
  const send = (x: Record<string, unknown>) => chrome.runtime.sendMessage({ target: 'background', ...x }).catch(() => {});
  runIntake(m.input, m.cfg, {
    fetch: (u, i) => fetch(u, i),
    onProgress: (progress) => void send({ type: 'progress', progress }),
  }).then(
    (r) => send({ type: 'result', ok: true, ...r }),
    (e) => send({ type: 'result', ok: false, code: e instanceof IntakeError ? e.code : 'network' }),
  );
});

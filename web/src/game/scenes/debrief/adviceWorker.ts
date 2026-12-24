// Flies the alternatives off the picture's thread. It loads its own copy of the engine's tables (from the browser's
// cache), answers once and is closed. Without the real tables it says so instead of answering: never advice from a stand-in.
import { isLive, loadEngine, setDataBase, type MissionDesign, type SimResult } from '../../../engineAdapter';
import { adviceNow } from './change';

self.onmessage = (e: MessageEvent<{ page: string; design: MissionDesign; base: SimResult }>): void => {
  setDataBase(e.data.page);
  void loadEngine()
    .then(() => { if (!isLive()) throw new Error('no tables'); self.postMessage({ advice: adviceNow(e.data.design, e.data.base) }); })
    .catch((err: unknown) => self.postMessage({ failed: String(err) }));
};

import portal from '../portal.config.tsx';
import { openPortal } from '../kit/Portal.tsx';
import { LANG } from './language.ts';

const open = () => openPortal(portal);
// Without its words the platform still works, in English.
if (LANG === 'uk') {
  Promise.all([import('./uk.ts'), import('./Ukrainian.tsx')]).then(([{ speakUkrainian }, { Ukrainian }]) => { speakUkrainian(); openPortal({ ...portal, around: Ukrainian }); }, open);
} else open();

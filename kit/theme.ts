// The only place that loads a stylesheet. Neutral is the one theme Astryx maintains (docs/adr/0003-one-shell.md).
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import '@astryxdesign/theme-neutral/fonts.css';

export { neutralTheme as theme } from '@astryxdesign/theme-neutral/built';

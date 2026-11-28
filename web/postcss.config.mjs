/**
 * PostCSS de web/ (Next lo usa en build y en dev). Única transformación propia: la purga de astryx.css
 * (postcss-astryx-purga.cjs), que deja solo las reglas de los componentes de @astryxdesign/core que importa
 * web/src. No toca globals.css (clases sf-*), el reset ni el tema. Ver README, «CSS de Astryx».
 */
import purga from './postcss-astryx-purga.cjs';

export default {
  plugins: [purga()],
};

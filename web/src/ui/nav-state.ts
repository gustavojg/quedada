/** Estado del menú plegado de Nav.tsx tras una tecla: Escape lo cierra; cualquier otra tecla lo deja como está. */
export function nextOpen(open: boolean, key: string): boolean {
  return key === 'Escape' ? false : open;
}

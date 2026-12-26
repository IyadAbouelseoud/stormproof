// How many pictures the canvas has really drawn. The light rig holds the last one while shaders are built, so counting
// animation frames says nothing about what the player sees.
/** `skip`: this animation frame is not drawn. Phones with 120 pictures a second get every second one, and stay cool.
 *  `partial`: something new is on stage whose shaders are not ready, and it was left out of this picture. */
export const drawn = { count: 0, live: false, skip: false, partial: false };
/** The first scene is up before its room: nothing is drawn, and the words stand on black, until the room's files are in. */
export const room = { coming: false };

const frame = (): Promise<void> => new Promise((r) => { if (typeof requestAnimationFrame === 'undefined') r(); else { requestAnimationFrame(() => r()); setTimeout(r, 120); } });
/** Resolves when what is on stage now has been drawn, or after `most` milliseconds. */
export async function pictured(most = 9000): Promise<void> {
  // Two turns for React to mount and the rig to notice; then pictures that hold the new scene.
  await frame(); await frame();
  if (!drawn.live) return;
  const from = drawn.count;
  const t0 = performance.now();
  while (drawn.live && drawn.count < from + 3 && performance.now() - t0 < most && document.visibilityState !== 'hidden') await frame();
}

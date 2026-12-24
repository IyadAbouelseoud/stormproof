// An embroidered patch, sewn for a mission or a challenge. AI art, listed in public/img/patches/manifest.json.
import React from 'react';
export function Patch({ id, size = 88 }: { id: string; size?: number }): React.JSX.Element {
  return <img className="sp-patch" src={`${import.meta.env.BASE_URL}img/patches/${id}.webp`} width={size} height={size} alt="" draggable={false} />;
}

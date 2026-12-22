// Title: the live hall, one lamp. Stub by the lead; the look agent owns this file, the frame agent owns the rest of the folder.
import React from 'react';
import { SITE } from '../../core/contracts';
import { Hall } from '../../places/Hall';
import { Satellite } from '../../satellite/Satellite';

export function TitleWorld(): React.JSX.Element {
  return (
    <>
      <Hall />
      <group position={[...SITE.fixture.center]}><Satellite formFactor="3U" parts={{}} /></group>
    </>
  );
}

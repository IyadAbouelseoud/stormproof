// One broken model or scene must not take the game down: it goes missing and says so in the console.
import React, { Component } from 'react';

export class Contained extends Component<{ name: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  componentDidCatch(e: unknown): void { console.error(`[stage] ${this.props.name} failed`, e); }
  render(): React.ReactNode { return this.state.failed ? null : this.props.children; }
}

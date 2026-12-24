// quests.js — the courier's job chain across Sable Coast.
// Each job sends the player somewhere new, so finishing the chain means
// having crossed the whole island: coast, town, peak, mesa, lake, falls.

import { landmark } from './world.js';

export const QUESTS = [
  { from: 'harbor', to: 'town', item: 'a crate of smoked kippers', reward: 30,
    say: 'Harbourmaster Brine: "Kippers for the market, before they argue back."' },
  { from: 'town', to: 'lighthouse', item: 'lamp oil and a spare wick', reward: 45,
    say: 'Baker Ansel: "Old Pell at Gullspire burns through oil like gossip."' },
  { from: 'lighthouse', to: 'windmill', item: 'a sack of lighthouse rye', reward: 60,
    say: 'Keeper Pell: "Rye for Marta at the windmill. Mind the south road."' },
  { from: 'windmill', to: 'grove', item: 'a bundle of flour sacks', reward: 55,
    say: 'Miller Marta: "The grove hermit pays in honey and riddles."' },
  { from: 'grove', to: 'peak', item: 'a sealed weather journal', reward: 90,
    say: 'Hermit Wren: "Take this up Mount Vesper. Read the sky on the way."' },
  { from: 'peak', to: 'observatory', item: 'a brass star chart', reward: 110,
    say: 'The journal\'s last page: "Halden Observatory. Do not bend the chart."' },
  { from: 'observatory', to: 'mesa', item: 'a telescope lens, wrapped twice', reward: 80,
    say: 'Astronomer Halden: "The camp smith can re-silver this lens."' },
  { from: 'mesa', to: 'lake', item: 'a repaired fishing reel', reward: 70,
    say: 'Smith Rosa: "Mirror Lake at dusk. Someone there owes me a trout."' },
  { from: 'lake', to: 'falls', item: 'a picnic basket, still warm', reward: 65,
    say: 'Fisher June: "Ternfall picnic. Whoever it is, they picked a fine spot."' },
  { from: 'falls', to: 'harbor', item: 'a bottle with a map inside', reward: 120,
    say: 'A note in the basket: "Bring the bottle home to Emberwick Harbor."' },
];

export class QuestLog {
  constructor() {
    this.index = 0;
    this.carrying = false;
    this.done = 0;
    this.message = '';
    this.messageUntil = 0;
  }

  current() { return this.index < QUESTS.length ? QUESTS[this.index] : null; }

  // Where the route line should point right now.
  target() {
    const q = this.current();
    if (!q) return null;
    return landmark(this.carrying ? q.to : q.from);
  }

  objectiveText() {
    const q = this.current();
    if (!q) return 'Every delivery made — Sable Coast is yours to roam.';
    return this.carrying
      ? `Deliver ${q.item} to ${landmark(q.to).name}`
      : `Pick up ${q.item} at ${landmark(q.from).name}`;
  }

  // Called when the player stands at a landmark; returns coins earned.
  interact(placeId, now) {
    const q = this.current();
    if (!q) return 0;
    if (!this.carrying && placeId === q.from) {
      this.carrying = true;
      this.message = q.say;
      this.messageUntil = now + 6;
      return 0;
    }
    if (this.carrying && placeId === q.to) {
      this.carrying = false;
      this.index += 1;
      this.done += 1;
      this.message = `Delivered! +${q.reward} coins.`;
      this.messageUntil = now + 5;
      return q.reward;
    }
    return 0;
  }
}
